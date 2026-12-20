import type { KnowledgeLevel, Language } from "./KnowledgeEntry";

export type ChatStatus =
  | "answered"
  | "chip_direct"
  | "filtered"
  | "no_answer"
  | "degraded"
  | "expired";

export interface ChatSource {
  id: string;
  level: KnowledgeLevel;
  updatedAt: string;
  referenceUrl?: string;
}

export interface ChatResponse {
  status: ChatStatus;
  language: Language;
  answer: string;
  usedEntryIds: string[];
  sources: ChatSource[];
  usedLlm: boolean;
  lowConfidence?: boolean;
  note?: string;
}

export interface LlmDecision {
  intent: "portfolio_question" | "off_topic" | "smalltalk" | "abuse";
  entryIds: string[];
  confidence: "high" | "medium" | "low";
  language: Language;
}
