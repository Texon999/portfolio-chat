export interface AdminAuthPort {
  verifyCredentials(email: string, password: string): Promise<boolean>;
  issueToken(): Promise<{ token: string; expiresAt: string }>;
  verifyToken(token: string): Promise<boolean>;
}

export interface AdminPendingQuestion {
  id: string;
  text_sanitized: string;
  language: "es" | "en";
  reason: string;
  occurrences: number;
  first_seen: string;
  last_seen: string;
}

export interface AdminDataPort {
  status(): Promise<{ results: Array<{ status: string; count: number }> }>;
  pending(
    status: "open" | "answered" | "dismissed",
    limit: number,
  ): Promise<{ results: AdminPendingQuestion[] }>;
  dismiss(id: string, now: string): Promise<boolean>;
  answerPending(
    id: string,
    entry: AdminEntryDraft,
    now: string,
  ): Promise<string | null>;
  listEntries(): Promise<{ results: Array<Record<string, unknown>> }>;
  getEntry(id: string): Promise<Record<string, unknown> | null>;
  softDelete(id: string, now: string): Promise<boolean>;
  createEntry(entry: AdminEntryDraft, now: string): Promise<string>;
  updateEntry(
    id: string,
    entry: AdminEntryDraft,
    now: string,
  ): Promise<boolean>;
  updateProfile(profile: ProfileInfo, now: string): Promise<void>;
  updateChips(chips: SuggestedChip[], now: string): Promise<void>;
  metrics(): Promise<Record<string, unknown>>;
  exportContent(): Promise<Record<string, unknown>>;
}

export interface AdminEntryDraft {
  es: { question: string; answer: string };
  en?: { question: string; answer: string };
  category:
    | "perfil"
    | "disponibilidad"
    | "stack"
    | "buenas_practicas"
    | "proyectos"
    | "formacion"
    | "proceso";
  level: "dominio" | "aprendiendo" | "no_lo_he_trabajado";
  tags: string[];
  aliases: string[];
  validUntil?: string;
  referenceUrl?: string;
  publish: boolean;
}
import type {
  ProfileInfo,
  SuggestedChip,
} from "../../domain/model/KnowledgeEntry";
