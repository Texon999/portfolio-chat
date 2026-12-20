import type {
  ChatResponse,
  Language,
  ProfileResponse,
  SuggestedChip,
} from "../types/api";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8787"
).replace(/\/$/, "");

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error(`API error (${response.status}) on ${path}`);
  }

  return (await response.json()) as T;
}

export const chatApi = {
  getBaseUrl(): string {
    return API_BASE_URL;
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
};
