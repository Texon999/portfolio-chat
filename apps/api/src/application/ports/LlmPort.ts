import type { LlmDecision } from "../../domain/model/ChatModels";
import type {
  KnowledgeEntry,
  Language,
  UnworkedTopics,
} from "../../domain/model/KnowledgeEntry";

export interface LlmQuery {
  question: string;
  language: Language;
  entries: KnowledgeEntry[];
  unworkedTopics: UnworkedTopics;
}

export interface LlmPort {
  answer(query: LlmQuery): Promise<LlmDecision>;
}
