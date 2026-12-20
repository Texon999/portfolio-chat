export type Language = "es" | "en";

export type KnowledgeLevel = "dominio" | "aprendiendo" | "no_lo_he_trabajado";

export type ChatStatus =
  | "answered"
  | "chip_direct"
  | "filtered"
  | "undocumented"
  | "degraded"
  | "expired";

export interface ProfileResponse {
  fullName: string;
  role: string;
  location: string;
  workMode: string;
  availability: {
    labelEs: string;
    labelEn: string;
    expired: boolean;
    validUntil: string;
  };
  links: {
    github: string;
    linkedin: string;
    cv: string;
    repository: string;
  };
  updatedAt: string;
}

export interface SuggestedChip {
  entryId: string;
  label: {
    es: string;
    en: string;
  };
}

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

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  status?: ChatStatus;
  sources?: ChatSource[];
  note?: string;
}
