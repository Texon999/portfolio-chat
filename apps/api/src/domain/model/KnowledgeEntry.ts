export type Language = "es" | "en";

export type KnowledgeCategory =
  | "perfil"
  | "disponibilidad"
  | "stack"
  | "buenas_practicas"
  | "proyectos"
  | "formacion"
  | "proceso";

export type KnowledgeLevel = "dominio" | "aprendiendo" | "no_lo_he_trabajado";

export interface LocalizedText {
  es: string;
  en?: string;
}

export interface KnowledgeEntry {
  id: string;
  category: KnowledgeCategory;
  tags: string[];
  aliases: string[];
  level: KnowledgeLevel;
  updatedAt: string;
  validUntil?: string;
  referenceUrl?: string;
  question: LocalizedText;
  answer: LocalizedText;
}

export interface SuggestedChip {
  entryId: string;
  label: {
    es: string;
    en: string;
  };
}

export interface ProfileInfo {
  fullName: string;
  role: string;
  location: string;
  workMode: string;
  availability: {
    labelEs: string;
    labelEn: string;
    validUntil: string;
    fallbackEs: string;
    fallbackEn: string;
  };
  links: {
    github: string;
    linkedin: string;
    cv: string;
    repository: string;
  };
  updatedAt: string;
}

export interface UnworkedTopics {
  updatedAt: string;
  note?: string;
  topics: string[];
}
