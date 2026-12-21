import type { components, paths } from "./generated-api";

export type Language = components["schemas"]["Language"];
export type KnowledgeLevel = components["schemas"]["KnowledgeLevel"];
export type ChatStatus = components["schemas"]["ChatStatus"];
export type ProfileResponse = components["schemas"]["ProfileResponse"];
export type ChatSource = components["schemas"]["ChatSource"];
export type ChatResponse = components["schemas"]["ChatResponse"];
export type SuggestedChip =
  paths["/api/chips"]["get"]["responses"][200]["content"]["application/json"]["chips"][number];

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  status?: ChatStatus;
  sources?: ChatSource[];
  note?: string;
  requestId?: string;
  lowConfidence?: boolean;
}
