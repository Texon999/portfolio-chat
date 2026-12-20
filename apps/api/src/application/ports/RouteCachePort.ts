import type { LlmDecision } from "../../domain/model/ChatModels";

export interface RouteCachePort {
  get(question: string, version: number): Promise<LlmDecision | null>;
  set(question: string, version: number, decision: LlmDecision): Promise<void>;
}
