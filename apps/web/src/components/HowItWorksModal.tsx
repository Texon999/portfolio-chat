import { useEffect } from "react";
import { chatApi } from "../services/chatApi";
import type { Language } from "../types/api";

interface HowItWorksModalProps {
  open: boolean;
  language: Language;
  repositoryUrl?: string;
  onClose: () => void;
}

export function HowItWorksModal({
  open,
  language,
  repositoryUrl,
  onClose,
}: HowItWorksModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        language === "en" ? "How this chat works" : "Cómo funciona este chat"
      }
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-md space-y-3 rounded-lg bg-white p-5 text-sm text-slate-700 shadow-lg">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            {language === "en"
              ? "How this chat works"
              : "Cómo funciona este chat"}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="text-slate-500"
          >
            ✕
          </button>
        </div>

        <ol className="list-decimal space-y-1 pl-5">
          <li>
            {language === "en"
              ? "Suggested chips read straight from JSON (0 LLM calls)."
              : "Los chips sugeridos leen directo del JSON (0 llamadas al LLM)."}
          </li>
          <li>
            {language === "en"
              ? "Domain filters block spam, greetings, and prompt injections."
              : "Filtros puros en el dominio bloquean ruido, saludos e inyecciones."}
          </li>
          <li>
            {language === "en"
              ? "One LLM call validates JSON output and cited entry IDs."
              : "Una sola llamada valida la respuesta JSON y los IDs citados."}
          </li>
          <li>
            {language === "en"
              ? "If quota runs out or fails, local fallback keeps answering."
              : "Si falla o se agota la cuota, responde el respaldo local."}
          </li>
        </ol>

        <div className="flex gap-4 pt-2">
          <a
            href={`${chatApi.getBaseUrl()}/docs`}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            Swagger UI (/docs)
          </a>
          {repositoryUrl && (
            <a
              href={repositoryUrl}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              {language === "en" ? "Repository" : "Repositorio"}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
