import type { components, paths } from "./generated-api";

export type LanguageCode = components["schemas"]["Language"];
export type KnowledgeLevel = components["schemas"]["KnowledgeLevel"];
export type ChatStatus = components["schemas"]["ChatStatus"];
export type ProfileResponse = components["schemas"]["ProfileResponse"];
export type ChatSource = components["schemas"]["ChatSource"];
export type ChatResponseDto = components["schemas"]["ChatResponse"];
export type RawSuggestedChip =
  paths["/api/chips"]["get"]["responses"][200]["content"]["application/json"]["chips"][number];

export interface SuggestedChipDto {
  entryId: string;
  label: string;
}

export interface PortfolioProfileDto {
  name: string;
  suggestedChips: SuggestedChipDto[];
  profile?: ProfileResponse;
}

// Preguntas de respaldo cuando la API todavía no devuelve chips publicados.
// Los entryId coinciden con las fichas publicadas del portafolio.
export const DEFAULT_SUGGESTED_CHIPS: SuggestedChipDto[] = [
  { entryId: "cuentame-de-ti", label: "¿Quién es Juan David?" },
  { entryId: "tecnologias", label: "¿Cuál es tu stack?" },
  { entryId: "proyectos", label: "Háblame de tus proyectos" },
  { entryId: "disponibilidad-inicio", label: "¿Cuál es tu disponibilidad?" },
];

export interface ChatRequestDto {
  message: string;
  language: LanguageCode;
}

export interface ChatChipRequestDto {
  entryId: string;
  language: LanguageCode;
}

export interface ChatFeedbackRequestDto {
  requestId: string;
  helpful: boolean;
}

export interface UnansweredQuestionRequestDto {
  question: string;
  requestId: string | null;
  language: LanguageCode;
  createdAt: string;
}

export const MAX_CHARS = 500;
export const DEFAULT_LANGUAGE: LanguageCode = "es";
export const FALLBACK_DISPLAY_NAME = "Juan David Zambrano Becerra";

export type UiMessageStatus = ChatStatus | "network_error";
export type FeedbackValue = "up" | "down" | null;
export type UnansweredSaveStatus = "saving" | "saved" | "error" | null;
export type MascotMood = "idle" | "loading" | "happy" | "warn";
export type SimulationMode = "auto" | UiMessageStatus;

export type RetryPayload =
  | { type: "message"; value: string }
  | { type: "chip"; value: SuggestedChipDto };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  requestId?: string | null;
  status?: UiMessageStatus;
  usedEntryIds?: string[];
  note?: string | null;
  lowConfidence?: boolean;
  unansweredStatus?: UnansweredSaveStatus;
  feedback?: FeedbackValue;
  feedbackPending?: boolean;
  retryPayload?: RetryPayload;
}

export const SIMULATION_OPTIONS: Array<{ id: SimulationMode; label: string }> =
  [
    { id: "auto", label: "Normal (automático)" },
    { id: "answered", label: "answered" },
    { id: "chip_direct", label: "chip_direct" },
    { id: "degraded", label: "degraded" },
    { id: "no_answer", label: "no_answer" },
    { id: "filtered", label: "filtered" },
    { id: "expired", label: "expired" },
    { id: "network_error", label: "error de red" },
  ];
