import type { Language } from "../../domain/model/KnowledgeEntry";

export interface UnansweredLogRecord {
  sanitizedQuestion: string;
  language: Language;
  reason:
    | "llm_unanswerable"
    | "invalid_cited_id"
    | "no_local_fallback"
    | "low_confidence";
  createdAt: string;
}

export interface UnansweredLogPort {
  record(entry: UnansweredLogRecord): Promise<void>;
}
