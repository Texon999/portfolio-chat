import type {
  ChatResponse,
  Language,
  ProfileResponse,
  SuggestedChip,
} from "../types/api";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8787"
).replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    const retryHeader = response.headers.get("Retry-After");
    throw new ApiError(
      response.status,
      `API error (${response.status}) on ${path}`,
      retryHeader ? Number(retryHeader) : undefined,
    );
  }

  return (await response.json()) as T;
}

export const chatApi = {
  getBaseUrl(): string {
    return API_BASE_URL;
  },

  getHealth(): Promise<{ ok: boolean; service: string; timestamp: string }> {
    return requestJson("/api/health");
  },

  getReadiness(): Promise<{ ok: boolean; requestId: string }> {
    return requestJson("/api/ready");
  },

  getOpenApi(): Promise<unknown> {
    return requestJson("/openapi.json");
  },

  async getDocumentation(): Promise<string> {
    const response = await fetch(`${API_BASE_URL}/docs`);
    if (!response.ok)
      throw new Error(`API error (${response.status}) on /docs`);
    return response.text();
  },

  getProfile(): Promise<ProfileResponse> {
    return requestJson<ProfileResponse>("/api/profile");
  },

  async getChips(): Promise<SuggestedChip[]> {
    const data = await requestJson<{ chips: SuggestedChip[] }>("/api/chips");
    return data.chips;
  },

  askChip(entryId: string, language: Language): Promise<ChatResponse> {
    return requestJson<ChatResponse>("/api/chat/chip", {
      method: "POST",
      body: JSON.stringify({ entryId, language }),
    });
  },

  sendMessage(message: string, language: Language): Promise<ChatResponse> {
    return requestJson<ChatResponse>("/api/chat", {
      method: "POST",
      body: JSON.stringify({ message, language }),
    });
  },

  sendFeedback(
    requestId: string,
    helpful: boolean,
    comment?: string,
  ): Promise<{ ok: true; requestId: string }> {
    return requestJson("/api/chat/feedback", {
      method: "POST",
      body: JSON.stringify({ requestId, helpful, comment }),
    });
  },
};
