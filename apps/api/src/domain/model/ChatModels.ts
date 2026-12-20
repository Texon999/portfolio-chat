import type { KnowledgeLevel, Language } from "./KnowledgeEntry";

export type ChatStatus =
  | "answered"
  | "chip_direct"
  | "filtered"
  | "undocumented"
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
  note?: string;
}

export interface LlmDecision {
  answerable: boolean;
  answer: string;
  usedEntryIds: string[];
}
