import type { ChatResponse, ChatSource } from "../../domain/model/ChatModels";
import type {
  KnowledgeEntry,
  Language,
} from "../../domain/model/KnowledgeEntry";
import { detectLanguage } from "../../domain/policies/LanguagePolicy";
import { MessageFilterPolicy } from "../../domain/policies/MessageFilterPolicy";
import { PiiSanitizerPolicy } from "../../domain/policies/PiiSanitizerPolicy";
import { ValidityPolicy } from "../../domain/policies/ValidityPolicy";
import {
  LocalKnowledgeMatcher,
  type ClearLocalMatch,
} from "../../domain/services/LocalKnowledgeMatcher";
import type { KnowledgePort } from "../ports/KnowledgePort";
import {
  LlmDisabledError,
  LlmProviderError,
  type LlmPort,
} from "../ports/LlmPort";
import type { RateLimitPort } from "../ports/RateLimitPort";
import type { RouteCachePort } from "../ports/RouteCachePort";
import type { UnansweredLogPort } from "../ports/UnansweredLogPort";

const TWO_TOPIC_CLARIFICATION =
  "Veo que me preguntas dos cosas. ¿Me las preguntas una a la vez?";
const FILTERED_ANSWER_ES =
  "De eso no tengo información, pero puedo contarte sobre mis proyectos, tecnologías o disponibilidad.";
const FILTERED_ANSWER_EN =
  "I don't have information about that, but I can tell you about my projects, technologies, or availability.";

export interface AnswerQuestionDependencies {
  knowledge: KnowledgePort;
  llm: LlmPort;
  rateLimit: RateLimitPort;
  unansweredLog: UnansweredLogPort;
  routeCache?: RouteCachePort;
  clock?: () => Date;
}

export interface AskQuestionInput {
  message: string;
  language?: Language;
  ipAddress?: string;
  requestId?: string;
}

export class AnswerQuestionUseCase {
  private readonly filterPolicy = new MessageFilterPolicy();
  private readonly validityPolicy = new ValidityPolicy();
  private readonly piiSanitizer = new PiiSanitizerPolicy();
  private readonly localMatcher = new LocalKnowledgeMatcher();
  private readonly clock: () => Date;

  constructor(private readonly deps: AnswerQuestionDependencies) {
    this.clock = deps.clock ?? (() => new Date());
  }

  async getProfile() {
    const profile = await this.deps.knowledge.getProfile();
    const expired = this.validityPolicy.isExpired(
      profile.availability.validUntil,
      this.clock(),
    );
    return {
      fullName: profile.fullName,
      role: profile.role,
      location: profile.location,
      workMode: profile.workMode,
      availability: {
        labelEs: expired
          ? profile.availability.fallbackEs
          : profile.availability.labelEs,
        labelEn: expired
          ? profile.availability.fallbackEn
          : profile.availability.labelEn,
        expired,
        validUntil: profile.availability.validUntil,
      },
      links: profile.links,
      updatedAt: profile.updatedAt,
    };
  }

  getChips() {
    return this.deps.knowledge.getChips();
  }

  async answerByChip(
    entryId: string,
    preferredLanguage?: Language,
  ): Promise<ChatResponse | null> {
    const entry = await this.deps.knowledge.getEntryById(entryId);
    if (!entry) return null;

    const language = preferredLanguage ?? "es";
    const now = this.clock();

    if (this.validityPolicy.isExpired(entry.validUntil, now)) {
      return this.buildExpiredResponse(entry, language);
    }

    const localized = this.pickEntryAnswer(entry, language);
    return {
      status: "chip_direct",
      language,
      answer: localized.text,
      usedEntryIds: [entry.id],
      sources: [this.toSource(entry)],
      usedLlm: false,
      note: localized.note,
    };
  }

  async answerQuestion(input: AskQuestionInput): Promise<ChatResponse> {
    const language = detectLanguage(input.message, input.language);
    const now = this.clock();

    // 1. Filtros baratos de dominio (0 costo de cuota)
    const filterResult = this.filterPolicy.evaluate(input.message, language);
    if (filterResult.kind !== "allow") {
      return {
        status: "filtered",
        language,
        answer: filterResult.answer,
        usedEntryIds: [],
        sources: [],
        usedLlm: false,
      };
    }

    // 2. Límite por ráfaga y tope diario global -> modo degradado (5b)
    const limit = await this.deps.rateLimit.checkAndConsume(
      input.ipAddress ?? "unknown",
      now,
    );
    if (!limit.allowed && limit.reason === "burst_limit") {
      throw new Error("RATE_LIMITED");
    }
    if (!limit.allowed) {
      return this.buildDegradedResponse(input.message, language, now);
    }

    // 3. Llamada única al proveedor de routing con la base vigente (las entradas vencidas no se envían como actuales)
    const allEntries = await this.deps.knowledge.getAllEntries();
    const activeEntries = allEntries.filter(
      (entry) => !this.validityPolicy.isExpired(entry.validUntil, now),
    );
    const activeMap = new Map(activeEntries.map((entry) => [entry.id, entry]));

    const distinctTopics = this.localMatcher.findDistinctTopicMatches(
      input.message,
      activeEntries,
    );
    if (distinctTopics.length >= 2) {
      return {
        status: "answered",
        language,
        answer: TWO_TOPIC_CLARIFICATION,
        usedEntryIds: [],
        sources: [],
        usedLlm: false,
      };
    }

    try {
      const localMatch = this.localMatcher.findClearMatch(
        input.message,
        activeEntries,
      );
      if (localMatch) {
        this.logLocalMatchSkip(input, language, localMatch);
        return this.buildLocalMatchResponse(localMatch.entry, language);
      }

      const normalizedQuestion = input.message
        .normalize("NFKC")
        .trim()
        .replace(/\s+/g, " ")
        .toLocaleLowerCase(language);
      const kbVersion = await this.deps.knowledge.getKbVersion();
      const cached = await this.deps.routeCache?.get(
        normalizedQuestion,
        kbVersion,
      );

      const matches = this.localMatcher.findTopMatches(
        input.message,
        activeEntries,
        12,
      );
      const shortlistEntries =
        matches.length > 0
          ? matches.map(({ entry }) => entry)
          : activeEntries.slice(0, 12);
      const shortlist = shortlistEntries.map((entry) => ({
        id: entry.id,
        questions: [
          entry.question.es,
          ...(entry.question.en ? [entry.question.en] : []),
        ],
        aliases: entry.aliases,
      }));
      const decision =
        cached ??
        (await this.deps.llm.answer({
          question: normalizedQuestion,
          language,
          entries: shortlist,
        }));
      if (!cached)
        await this.deps.routeCache?.set(
          normalizedQuestion,
          kbVersion,
          decision,
        );

      if (decision.intent !== "portfolio_question") {
        return {
          status: "filtered",
          language,
          answer: language === "en" ? FILTERED_ANSWER_EN : FILTERED_ANSWER_ES,
          usedEntryIds: [],
          sources: [],
          usedLlm: true,
        };
      }
      if (decision.confidence !== "high" || decision.entryIds.length === 0) {
        const reason =
          decision.confidence === "medium" && decision.entryIds.length > 0
            ? "low_confidence"
            : "llm_unanswerable";
        await this.logUnanswered(input.message, language, reason, now);
        return this.buildNoAnswerResponse(language);
      }

      const selected = decision.entryIds.map((id) => activeMap.get(id));
      if (selected.some((entry) => !entry)) {
        await this.logUnanswered(
          input.message,
          language,
          "invalid_cited_id",
          now,
        );
        return this.buildNoAnswerResponse(language);
      }
      const entries = selected as KnowledgeEntry[];

      return {
        status: "answered",
        language,
        answer: entries
          .map((entry) => this.pickEntryAnswer(entry, language).text)
          .join("\n\n"),
        usedEntryIds: entries.map((entry) => entry.id),
        sources: entries.map((entry) => this.toSource(entry)),
        usedLlm: true,
      };
    } catch (error) {
      // 5b. Si el proveedor falla o tarda demasiado, responder desde el JSON local
      this.logRoutingFailure(input, error);
      return this.buildDegradedResponse(input.message, language, now);
    }
  }

  private logRoutingFailure(input: AskQuestionInput, error: unknown): void {
    if (error instanceof LlmDisabledError) return;
    const providerError = error instanceof LlmProviderError ? error : undefined;
    console.error(
      JSON.stringify({
        event: providerError ? "llm_provider_failed" : "llm_routing_failed",
        requestId: input.requestId ?? null,
        provider:
          providerError?.provider ?? this.deps.llm.provider ?? "unknown",
        name: error instanceof Error ? error.name : "UnknownError",
        message:
          error instanceof Error ? error.message : "Unknown routing error.",
        ...(providerError?.status !== undefined
          ? { status: providerError.status }
          : {}),
      }),
    );
  }

  private logLocalMatchSkip(
    input: AskQuestionInput,
    language: Language,
    match: ClearLocalMatch,
  ): void {
    console.info(
      JSON.stringify({
        event: "local_match_skip_llm",
        requestId: input.requestId ?? null,
        provider: this.deps.llm.provider ?? "unknown",
        language,
        entryId: match.entry.id,
        score: Number(match.score.toFixed(2)),
        margin: Number(match.margin.toFixed(2)),
      }),
    );
  }

  private buildLocalMatchResponse(
    entry: KnowledgeEntry,
    language: Language,
  ): ChatResponse {
    const localized = this.pickEntryAnswer(entry, language);
    return {
      status: "answered",
      language,
      answer: localized.text,
      usedEntryIds: [entry.id],
      sources: [this.toSource(entry)],
      usedLlm: false,
      ...(localized.note ? { note: localized.note } : {}),
    };
  }

  private async buildDegradedResponse(
    question: string,
    language: Language,
    now: Date,
  ): Promise<ChatResponse> {
    const entries = await this.deps.knowledge.getAllEntries();
    const best = this.localMatcher.findBestMatch(question, entries);

    if (!best) {
      await this.logUnanswered(question, language, "no_local_fallback", now);
      return this.buildNoAnswerResponse(language);
    }

    if (this.validityPolicy.isExpired(best.validUntil, now)) {
      return this.buildExpiredResponse(best, language);
    }

    const localized = this.pickEntryAnswer(best, language);
    return {
      status: "degraded",
      language,
      answer: localized.text,
      usedEntryIds: [best.id],
      sources: [this.toSource(best)],
      usedLlm: false,
      note:
        localized.note ??
        (language === "en"
          ? "Served directly from local JSON (fallback mode)."
          : "Respuesta directa desde el JSON local (modo respaldo)."),
    };
  }

  private buildExpiredResponse(
    entry: KnowledgeEntry,
    language: Language,
  ): ChatResponse {
    return {
      status: "expired",
      language,
      answer:
        language === "en"
          ? `This entry expired after ${entry.validUntil}. Please check my LinkedIn or header links for updated information.`
          : `Este dato venció después del ${entry.validUntil}. Por favor consulta mi LinkedIn o los enlaces de la cabecera para confirmar la información actualizada.`,
      usedEntryIds: [entry.id],
      sources: [this.toSource(entry)],
      usedLlm: false,
    };
  }

  private buildNoAnswerResponse(language: Language): ChatResponse {
    return {
      status: "no_answer",
      language,
      answer:
        language === "en"
          ? "I haven't documented that yet in my portfolio knowledge base, so I prefer not to guess."
          : "Eso aún no lo he documentado en la base de conocimiento de este portafolio, así que prefiero no inventar una respuesta.",
      usedEntryIds: [],
      sources: [],
      usedLlm: false,
    };
  }

  private pickEntryAnswer(
    entry: KnowledgeEntry,
    language: Language,
  ): { text: string; note?: string } {
    if (language === "en") {
      if (entry.answer.en && entry.answer.en.trim().length > 0) {
        return { text: entry.answer.en.trim() };
      }
      return {
        text: entry.answer.es.trim(),
        note: "Shown in Spanish because this entry doesn't have a reviewed English translation yet.",
      };
    }
    return { text: entry.answer.es.trim() };
  }

  private toSource(entry: KnowledgeEntry): ChatSource {
    return {
      id: entry.id,
      level: entry.level,
      updatedAt: entry.updatedAt,
      referenceUrl: entry.referenceUrl,
    };
  }

  private async logUnanswered(
    rawMessage: string,
    language: Language,
    reason:
      | "llm_unanswerable"
      | "invalid_cited_id"
      | "no_local_fallback"
      | "low_confidence",
    now: Date,
  ): Promise<void> {
    const sanitizedQuestion = this.piiSanitizer.sanitize(rawMessage);
    if (!sanitizedQuestion) return;

    await this.deps.unansweredLog.record({
      sanitizedQuestion,
      language,
      reason,
      createdAt: now.toISOString(),
    });
  }
}
