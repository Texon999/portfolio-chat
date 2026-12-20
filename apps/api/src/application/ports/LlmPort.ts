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

export interface LlmPort {
  answer(query: LlmQuery): Promise<LlmDecision>;
}
