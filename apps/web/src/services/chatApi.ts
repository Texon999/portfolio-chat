import {
  DEFAULT_LANGUAGE,
  DEFAULT_SUGGESTED_CHIPS,
  FALLBACK_DISPLAY_NAME,
  type ChatChipRequestDto,
  type ChatFeedbackRequestDto,
  type ChatRequestDto,
  type ChatResponseDto,
  type ChatStatus,
  type PortfolioProfileDto,
  type ProfileResponse,
  type RawSuggestedChip,
  type SimulationMode,
  type SuggestedChipDto,
  type UnansweredQuestionRequestDto,
} from "../types/api";

const ENDPOINTS = {
  profile: "/api/profile",
  chips: "/api/chips",
  chat: "/api/chat",
  chip: "/api/chat/chip",
  feedback: "/api/chat/feedback",
  unanswered: "/api/chat/unanswered",
} as const;

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8787"
).replace(/\/+$/, "");

export const IS_MOCK_API = import.meta.env.VITE_ENABLE_MOCK_API === "true";

const REQUEST_TIMEOUT_MS = 15000;

export class ApiError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<TResponse>(
  path: string,
  init: RequestInit = {},
): Promise<TResponse> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `Error HTTP ${response.status}`;
      try {
        const body = (await response.json()) as {
          message?: string;
          error?: string;
        };
        detail = body.message || body.error || detail;
      } catch {
        // Mantiene el mensaje genérico con el código HTTP
      }
      throw new ApiError(detail, response.status);
    }

    if (response.status === 204) {
      return undefined as TResponse;
    }

    return (await response.json()) as TResponse;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(
        "La API tardó demasiado en responder. Intenta de nuevo.",
      );
    }
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError("No fue posible conectar con la API del portafolio.");
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function mapRawChip(chip: RawSuggestedChip): SuggestedChipDto {
  const label =
    chip.label[DEFAULT_LANGUAGE] || chip.label.es || chip.label.en || "";
  return { entryId: chip.entryId, label };
}

// =============================================================================
// Modo mock opcional (solo activo con VITE_ENABLE_MOCK_API=true)
// =============================================================================
function makeMockId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function buildMockResponse(
  answer: string,
  status: ChatStatus,
  requestId: string,
  usedEntryIds: string[] = [],
): ChatResponseDto {
  const base = {
    requestId,
    status,
    language: DEFAULT_LANGUAGE,
    answer,
    usedEntryIds,
    sources: [],
    usedLlm: false,
  };

  switch (status) {
    case "degraded":
      return {
        ...base,
        lowConfidence: true,
        note: "El servicio principal respondió en modo respaldo. La información puede estar resumida.",
      };
    case "no_answer":
      return {
        ...base,
        answer:
          "No se encontró información verificada en el portafolio para responder exactamente a esa consulta.",
        lowConfidence: false,
        note: "Intenta reformular la pregunta o elige uno de los temas sugeridos.",
      };
    case "filtered":
      return {
        ...base,
        answer:
          "De eso no tengo información, pero puedo contarte sobre mis proyectos, tecnologías o disponibilidad.",
        lowConfidence: false,
        note: "Por seguridad, este asistente solo responde información pública del perfil.",
      };
    case "expired":
      return {
        ...base,
        answer:
          "La sesión o respuesta solicitada ha expirado. Envía la consulta de nuevo para actualizarla.",
        lowConfidence: false,
        note: "Código de estado: expired.",
      };
    case "chip_direct":
      return {
        ...base,
        lowConfidence: false,
        note: "Respuesta obtenida directamente desde el índice curado del perfil.",
      };
    case "answered":
    default:
      return {
        ...base,
        lowConfidence: false,
      };
  }
}

const MOCK_PROFILE: PortfolioProfileDto = {
  name: FALLBACK_DISPLAY_NAME,
  suggestedChips: DEFAULT_SUGGESTED_CHIPS,
};

function getMockAnswer(key: string): string {
  return `Respuesta de demostración para "${key}". Desactiva VITE_ENABLE_MOCK_API para consumir la API real en ${API_BASE_URL}.`;
}

// =============================================================================
// Métodos públicos del cliente API
// =============================================================================
export const chatApi = {
  baseUrl: API_BASE_URL,

  async fetchProfile(): Promise<PortfolioProfileDto> {
    if (IS_MOCK_API) {
      await sleep(180);
      return MOCK_PROFILE;
    }

    const [profileResult, chipsResult] = await Promise.allSettled([
      requestJson<ProfileResponse>(ENDPOINTS.profile, { method: "GET" }),
      requestJson<{ chips: RawSuggestedChip[] }>(ENDPOINTS.chips, {
        method: "GET",
      }),
    ]);

    if (profileResult.status === "rejected") {
      throw profileResult.reason;
    }

    const rawChips =
      chipsResult.status === "fulfilled" &&
      Array.isArray(chipsResult.value.chips)
        ? chipsResult.value.chips
        : [];

    return {
      name: profileResult.value.fullName || FALLBACK_DISPLAY_NAME,
      suggestedChips:
        rawChips.length > 0
          ? rawChips.map(mapRawChip)
          : DEFAULT_SUGGESTED_CHIPS,
      profile: profileResult.value,
    };
  },

  async sendMessage(
    message: string,
    simulationMode: SimulationMode = "auto",
  ): Promise<ChatResponseDto> {
    const payload: ChatRequestDto = {
      message,
      language: DEFAULT_LANGUAGE,
    };

    if (IS_MOCK_API) {
      await sleep(1100);
      if (simulationMode === "network_error") {
        throw new ApiError(
          "No fue posible conectar con la API del portafolio.",
        );
      }
      const status: ChatStatus =
        simulationMode === "auto" ? "answered" : simulationMode;
      return buildMockResponse(
        getMockAnswer(message),
        status,
        makeMockId("msg"),
      );
    }

    return requestJson<ChatResponseDto>(ENDPOINTS.chat, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async sendChip(
    entryId: string,
    simulationMode: SimulationMode = "auto",
  ): Promise<ChatResponseDto> {
    const payload: ChatChipRequestDto = {
      entryId,
      language: DEFAULT_LANGUAGE,
    };

    if (IS_MOCK_API) {
      await sleep(800);
      if (simulationMode === "network_error") {
        throw new ApiError("No fue posible consultar la pregunta sugerida.");
      }
      const status: ChatStatus =
        simulationMode === "auto" ? "chip_direct" : simulationMode;
      return buildMockResponse(
        getMockAnswer(entryId),
        status,
        makeMockId("chip"),
        [entryId],
      );
    }

    return requestJson<ChatResponseDto>(ENDPOINTS.chip, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async sendFeedback(requestId: string, helpful: boolean): Promise<void> {
    const payload: ChatFeedbackRequestDto = { requestId, helpful };

    if (IS_MOCK_API) {
      await sleep(280);
      return;
    }

    await requestJson<unknown>(ENDPOINTS.feedback, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async reportUnansweredQuestion(
    question: string,
    requestId: string | null,
  ): Promise<void> {
    const payload: UnansweredQuestionRequestDto = {
      question,
      requestId,
      language: DEFAULT_LANGUAGE,
      createdAt: new Date().toISOString(),
    };

    if (IS_MOCK_API) {
      await sleep(220);
      return;
    }

    await requestJson<unknown>(ENDPOINTS.unanswered, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
