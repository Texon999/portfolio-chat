import type { ChatResponse } from "../../domain/model/ChatModels";

export interface ChatEventPort {
  record(
    requestId: string,
    response: ChatResponse,
    latencyMs: number,
    createdAt: string,
  ): Promise<void>;
  feedback(
    requestId: string,
    helpful: boolean,
    comment: string | undefined,
    createdAt: string,
  ): Promise<boolean>;
}
