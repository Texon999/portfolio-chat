import type { LlmDecision } from "../../domain/model/ChatModels";
import type { Language } from "../../domain/model/KnowledgeEntry";

export interface LlmCandidate {
  id: string;
  questions: string[];
  aliases: string[];
}

export interface LlmQuery {
  question: string;
  language: Language;
  entries: LlmCandidate[];
}

export type LlmProviderId = "gemini" | "workers-ai" | "none";

export interface LlmPort {
  readonly provider?: LlmProviderId;
  answer(query: LlmQuery): Promise<LlmDecision>;
}

export class LlmProviderError extends Error {
  readonly provider: Exclude<LlmProviderId, "none">;
  readonly status?: number;

  constructor(
    provider: Exclude<LlmProviderId, "none">,
    message: string,
    options?: { status?: number; cause?: unknown },
  ) {
    super(
      message,
      options?.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "LlmProviderError";
    this.provider = provider;
    this.status = options?.status;
  }
}

export class LlmDisabledError extends Error {
  constructor() {
    super("LLM routing is disabled by configuration.");
    this.name = "LlmDisabledError";
  }
}
