import { useEffect } from "react";
import { MAX_CHARS } from "../types/api";
import { XIcon } from "./Icons";

interface HowItWorksModalProps {
  isOpen: boolean;
  displayName: string;
  onClose: () => void;
  isDark: boolean;
}

const CONTRACT_STATES = [
  "answered",
  "chip_direct",
  "degraded",
  "no_answer",
  "filtered",
  "expired",
] as const;

export function HowItWorksModal({
  isOpen,
  displayName,
  onClose,
  isDark,
}: HowItWorksModalProps) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-it-works-title"
    >
      <button
        type="button"
        aria-label="Cerrar ventana"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-default"
      />

      <div
        className="relative z-10 w-full max-w-lg max-h-[85dvh] overflow-y-auto scrollbar-hide rounded-2xl border p-5 sm:p-6 shadow-2xl animate-modal-in space-y-5"
        style={{
          backgroundColor: isDark ? "#141418" : "#FFFFFF",
          borderColor: isDark ? "#2B2A30" : "#DFD7D7",
          color: isDark ? "#EAE4E4" : "#1E1A1A",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="how-it-works-title"
              className="text-base font-bold tracking-tight"
            >
              Cómo funciona este chat
            </h2>
            <p
              className="text-xs mt-1"
              style={{ color: isDark ? "#9E9698" : "#655D5F" }}
            >
              Portafolio interactivo de {displayName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar cómo funciona"
            className="btn-tactile inline-flex items-center justify-center w-8 h-8 rounded-lg border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B]"
            style={{
              borderColor: isDark ? "#2B2A30" : "#E2DADA",
              backgroundColor: isDark ? "#1B1A1F" : "#F8F5F5",
              color: isDark ? "#C8C0C0" : "#4E4646",
            }}
          >
            <XIcon size={15} />
          </button>
        </div>

        <div className="space-y-4 text-[13px] leading-relaxed">
          <p style={{ color: isDark ? "#C6BEBE" : "#3C3636" }}>
            Se pueden escribir preguntas libres (máximo {MAX_CHARS} caracteres)
            o seleccionar una pregunta sugerida para consultar información
            pública sobre el perfil profesional de Juan David. Cuando una
            consulta queda sin respuesta (
            <code className="font-mono text-[12px]">no_answer</code>), se envía
            a la base de datos para su revisión futura.
          </p>

          <div
            className="rounded-xl border p-3.5 space-y-2"
            style={{
              borderColor: isDark ? "#26252B" : "#E6DDDD",
              backgroundColor: isDark ? "#101013" : "#F9F6F6",
            }}
          >
            <p
              className="font-mono text-[10px] uppercase tracking-wider font-semibold"
              style={{ color: isDark ? "#C93B3B" : "#9E2626" }}
            >
              Contrato REST
            </p>
            <ul className="space-y-1.5 font-mono text-[11px]">
              <li>POST /api/chat → {'{ message, language: "es" }'}</li>
              <li>POST /api/chat/chip → {'{ entryId, language: "es" }'}</li>
              <li>POST /api/chat/feedback → {"{ requestId, helpful }"}</li>
              <li>
                POST /api/chat/unanswered →{" "}
                {'{ question, requestId, language: "es" }'}
              </li>
            </ul>
            <p
              className="text-[11px] pt-1"
              style={{ color: isDark ? "#8B8385" : "#6A6264" }}
            >
              Configura la API real mediante{" "}
              <code className="font-mono">VITE_API_BASE_URL</code> en{" "}
              <code className="font-mono">src/services/chatApi.ts</code>.
            </p>
          </div>

          <div className="space-y-1.5">
            <p
              className="font-mono text-[10px] uppercase tracking-wider font-semibold"
              style={{ color: isDark ? "#9E9698" : "#655D5F" }}
            >
              Estados contemplados
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CONTRACT_STATES.map((st) => (
                <span
                  key={st}
                  className="font-mono text-[10px] px-2 py-0.5 rounded-md border"
                  style={{
                    borderColor: isDark ? "#28272D" : "#E2DADA",
                    backgroundColor: isDark ? "#18181C" : "#F6F2F2",
                    color: isDark ? "#CFC7C7" : "#4B4343",
                  }}
                >
                  {st}
                </span>
              ))}
            </div>
          </div>

          <p
            className="text-xs border-t pt-3"
            style={{
              borderColor: isDark ? "#26252B" : "#E6DDDD",
              color: isDark ? "#91898B" : "#6B6365",
            }}
          >
            Privacidad: no envíes datos privados, contraseñas ni información
            confidencial; las consultas se procesan en una capa gratuita de IA.
          </p>
        </div>
      </div>
    </div>
  );
}
