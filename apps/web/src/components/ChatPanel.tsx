import { useState, type FormEvent } from "react";
import type { ChatMessage, ChatStatus, Language } from "../types/api";

interface ChatPanelProps {
  messages: ChatMessage[];
  language: Language;
  isSending: boolean;
  error: string | null;
  cooldownSeconds: number;
  onSend: (message: string) => void;
  onFeedback: (requestId: string, helpful: boolean) => void;
}

const STATUS_LABELS: Record<ChatStatus, { es: string; en: string }> = {
  chip_direct: { es: "Respuesta directa (JSON)", en: "Direct answer (JSON)" },
  answered: { es: "Respaldado en base", en: "Grounded in knowledge base" },
  degraded: { es: "Modo respaldo", en: "Fallback mode" },
  expired: { es: "Dato por actualizar", en: "Needs update" },
  no_answer: { es: "Aún no documentado", en: "Not documented yet" },
  filtered: { es: "Mensaje del sistema", en: "System notice" },
};

export function ChatPanel({
  messages,
  language,
  isSending,
  error,
  cooldownSeconds,
  onSend,
  onFeedback,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim() || isSending) return;
    onSend(draft);
    setDraft("");
  }

  return (
    <section className="flex flex-col gap-4">
      <div
        className="min-h-64 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
        aria-live="polite"
        aria-busy={isSending}
      >
        {messages.length === 0 && (
          <p className="text-sm text-slate-600">
            {language === "en"
              ? "Click a suggested chip or ask about my stack, best practices, or availability."
              : "Pulsa un chip sugerido o pregúntame sobre mi stack, buenas prácticas o disponibilidad."}
          </p>
        )}

        {messages.map((msg) => (
          <article
            key={msg.id}
            className={`rounded-lg p-3 text-sm ${
              msg.role === "user"
                ? "ml-auto max-w-[85%] bg-slate-900 text-white"
                : "mr-auto max-w-[90%] border border-slate-200 bg-white text-slate-800"
            }`}
          >
            <p className="whitespace-pre-wrap">{msg.text}</p>
            {msg.status && (
              <p className="mt-2 text-xs font-medium text-slate-500">
                {STATUS_LABELS[msg.status][language]}
              </p>
            )}
            {msg.note && (
              <p className="mt-1 text-xs text-amber-700">{msg.note}</p>
            )}
            {msg.lowConfidence && (
              <p className="mt-1 text-xs font-medium text-amber-700">
                {language === "en"
                  ? "Lower confidence; queued for review"
                  : "Confianza media; se envió a revisión"}
              </p>
            )}
            {msg.sources && msg.sources.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {msg.sources.map((src) => (
                  <span
                    key={src.id}
                    className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
                  >
                    {src.referenceUrl ? (
                      <a
                        href={src.referenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        {src.id} ({src.level})
                      </a>
                    ) : (
                      `${src.id} (${src.level})`
                    )}
                  </span>
                ))}
              </div>
            )}
            {msg.status === "no_answer" && (
              <p className="mt-1 text-xs text-slate-600">
                {language === "en"
                  ? "Your question was saved for review."
                  : "Tu pregunta quedó registrada para revisión."}
              </p>
            )}
            {msg.role === "assistant" && msg.requestId && (
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => onFeedback(msg.requestId!, true)}
                  className="text-xs underline"
                >
                  {language === "en" ? "Helpful" : "Útil"}
                </button>
                <button
                  type="button"
                  onClick={() => onFeedback(msg.requestId!, false)}
                  className="text-xs underline"
                >
                  {language === "en" ? "Not helpful" : "No útil"}
                </button>
              </div>
            )}
          </article>
        ))}

        {isSending && (
          <p className="text-xs text-slate-500">
            {language === "en"
              ? "Checking knowledge base..."
              : "Consultando base de conocimiento..."}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="flex gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={500}
            disabled={isSending || cooldownSeconds > 0}
            placeholder={
              language === "en"
                ? "Ask about my backend stack, practices, or availability..."
                : "Pregunta por mi stack backend, buenas prácticas o disponibilidad..."
            }
            className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            disabled={
              isSending || cooldownSeconds > 0 || draft.trim().length === 0
            }
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {language === "en" ? "Send" : "Enviar"}
          </button>
        </div>

        <p className="text-xs text-slate-500">
          {language === "en"
            ? "Privacy notice: Do not send private or confidential data. Questions may be processed on a free AI tier."
            : "Aviso: no envíes datos privados o confidenciales; las consultas se procesan en una capa gratuita de IA."}
        </p>
      </form>
    </section>
  );
}
