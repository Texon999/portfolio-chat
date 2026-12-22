import type { LlmDecision } from "../../../domain/model/ChatModels";
import {
  LlmDisabledError,
  type LlmPort,
} from "../../../application/ports/LlmPort";

export class DisabledLlmAdapter implements LlmPort {
  readonly provider = "none" as const;

  async answer(): Promise<LlmDecision> {
    throw new LlmDisabledError();
  }
}
