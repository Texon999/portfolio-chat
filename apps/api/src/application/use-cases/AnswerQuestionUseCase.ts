import type { ChatResponse, ChatSource } from "../../domain/model/ChatModels";
import type {
  KnowledgeEntry,
  Language,
} from "../../domain/model/KnowledgeEntry";
import { detectLanguage } from "../../domain/policies/LanguagePolicy";
import { MessageFilterPolicy } from "../../domain/policies/MessageFilterPolicy";
import { PiiSanitizerPolicy } from "../../domain/policies/PiiSanitizerPolicy";
import { ValidityPolicy } from "../../domain/policies/ValidityPolicy";
import { LocalKnowledgeMatcher } from "../../domain/services/LocalKnowledgeMatcher";
import type { KnowledgePort } from "../ports/KnowledgePort";
import type { LlmPort } from "../ports/LlmPort";
import type { RateLimitPort } from "../ports/RateLimitPort";
import type { UnansweredLogPort } from "../ports/UnansweredLogPort";

export interface AnswerQuestionDependencies {
  knowledge: KnowledgePort;
  llm: LlmPort;
  rateLimit: RateLimitPort;
  unansweredLog: UnansweredLogPort;
  clock?: () => Date;
}

export interface AskQuestionInput {
  message: string;
  language?: Language;
  ipAddress?: string;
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
    if (!limit.allowed) {
      return this.buildDegradedResponse(
        input.message,
        language,
        now,
        "quota_reached",
      );
    }

    // 3. Llamada única a Gemini con la base vigente (las entradas vencidas no se envían como actuales)
    const allEntries = await this.deps.knowledge.getAllEntries();
    const activeEntries = allEntries.filter(
      (entry) => !this.validityPolicy.isExpired(entry.validUntil, now),
    );
    const activeMap = new Map(activeEntries.map((entry) => [entry.id, entry]));

    try {
      const decision = await this.deps.llm.answer({
        question: input.message.trim(),
        language,
        entries: activeEntries,
        unworkedTopics: await this.deps.knowledge.getUnworkedTopics(),
      });

      // 4. Verificación estricta de IDs citados y respondibilidad
      if (!decision.answerable || decision.usedEntryIds.length === 0) {
        await this.logUnanswered(
          input.message,
          language,
          "llm_unanswerable",
          now,
        );
        return this.buildUndocumentedResponse(language);
      }

      const validSources: ChatSource[] = [];
      for (const id of decision.usedEntryIds) {
        const matched = activeMap.get(id);
        if (!matched) {
          await this.logUnanswered(
            input.message,
            language,
            "invalid_cited_id",
            now,
          );
          return this.buildUndocumentedResponse(language);
        }
        validSources.push(this.toSource(matched));
      }

      return {
        status: "answered",
        language,
        answer: decision.answer.trim(),
        usedEntryIds: validSources.map((s) => s.id),
        sources: validSources,
        usedLlm: true,
      };
    } catch {
      // 5b. Si Gemini falla o tarda demasiado, responder desde el JSON local
      return this.buildDegradedResponse(
        input.message,
        language,
        now,
        "llm_unavailable",
      );
    }
  }

  private async buildDegradedResponse(
    question: string,
    language: Language,
    now: Date,
    reason: "quota_reached" | "llm_unavailable",
  ): Promise<ChatResponse> {
    const entries = await this.deps.knowledge.getAllEntries();
    const best = this.localMatcher.findBestMatch(question, entries);

    if (!best) {
      await this.logUnanswered(question, language, "no_local_fallback", now);
      return {
        status: "degraded",
        language,
        answer:
          language === "en"
            ? "The AI assistant is temporarily in fallback mode and I couldn't match a direct entry. Try one of the suggested chips or check the profile links above."
            : "El chat está temporalmente en modo respaldo y no encontré una coincidencia directa. Prueba uno de los chips sugeridos o revisa los enlaces de la cabecera.",
        usedEntryIds: [],
        sources: [],
        usedLlm: false,
        note:
          reason === "quota_reached"
            ? "Límite temporal alcanzado."
            : "Respuesta local de respaldo.",
      };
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

  private buildUndocumentedResponse(language: Language): ChatResponse {
    return {
      status: "undocumented",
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
    reason: "llm_unanswerable" | "invalid_cited_id" | "no_local_fallback",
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
