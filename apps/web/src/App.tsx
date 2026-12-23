import { useCallback, useEffect, useRef, useState } from "react";
import { CanvasBackground } from "./components/CanvasBackground";
import { ChatPanel } from "./components/ChatPanel";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { HowItWorksModal } from "./components/HowItWorksModal";
import { CheckIcon, SlidersHorizontalIcon } from "./components/Icons";
import { PortfolioHeader } from "./components/PortfolioHeader";
import { usePortfolioChat } from "./hooks/usePortfolioChat";
import { IS_MOCK_API } from "./services/chatApi";
import {
  FALLBACK_DISPLAY_NAME,
  SIMULATION_OPTIONS,
  type MascotMood,
  type UiMessageStatus,
} from "./types/api";

const MASCOT_QUIPS = [
  "Pregunta lo que quieras",
  "¿Hablamos de su backend?",
  "¿Buscas practicante dev?",
  "Conoce sus proyectos",
  "Hazme clic :)",
  "Clean code + café",
] as const;

function readInitialTheme(): boolean {
  try {
    const saved = window.localStorage.getItem("portfolio-theme");
    if (saved === "light") return false;
    if (saved === "dark") return true;
  } catch {
    // Ignora restricciones de almacenamiento
  }
  return true;
}

function PortfolioWorkspace() {
  const [isDark, setIsDark] = useState<boolean>(readInitialTheme);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [simMenuOpen, setSimMenuOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Mascota pixelada con 30% de probabilidad de aparecer con gafas por defecto
  const [mascotMood, setMascotMood] = useState<MascotMood>("idle");
  const [mascotBubble, setMascotBubble] = useState("");
  const [defaultCool] = useState<boolean>(() => Math.random() < 0.3);
  const [mascotCool, setMascotCool] = useState<boolean>(defaultCool);

  const simMenuRef = useRef<HTMLDivElement | null>(null);
  const bubbleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moodTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coolTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mascotClicksRef = useRef(0);

  const showBubble = useCallback((text: string, duration = 2600) => {
    setMascotBubble(text);
    if (bubbleTimeoutRef.current) clearTimeout(bubbleTimeoutRef.current);
    bubbleTimeoutRef.current = setTimeout(() => {
      setMascotBubble("");
    }, duration);
  }, []);

  const reactToStatus = useCallback(
    (status: UiMessageStatus) => {
      if (status === "answered" || status === "chip_direct") {
        setMascotMood("happy");
        showBubble("¡Listo!", 1800);
      } else if (status === "degraded") {
        setMascotMood("warn");
        showBubble("Modo respaldo", 2200);
      } else if (status === "no_answer") {
        setMascotMood("idle");
        showBubble("Pregunta guardada", 2200);
      } else if (status === "filtered" || status === "network_error") {
        setMascotMood("warn");
        showBubble("Ups...", 2000);
      } else {
        setMascotMood("idle");
      }
      if (moodTimeoutRef.current) clearTimeout(moodTimeoutRef.current);
      moodTimeoutRef.current = setTimeout(() => setMascotMood("idle"), 1400);
    },
    [showBubble],
  );

  const handlePositiveFeedback = useCallback(() => {
    setMascotMood("happy");
    showBubble("¡Gracias!", 1800);
    if (moodTimeoutRef.current) clearTimeout(moodTimeoutRef.current);
    moodTimeoutRef.current = setTimeout(() => setMascotMood("idle"), 1300);
  }, [showBubble]);

  const chat = usePortfolioChat({
    onStatusChange: reactToStatus,
    onPositiveFeedback: handlePositiveFeedback,
  });

  useEffect(() => {
    if (chat.isLoading) {
      setMascotMood("loading");
    }
  }, [chat.isLoading]);

  useEffect(() => {
    try {
      window.localStorage.setItem("portfolio-theme", isDark ? "dark" : "light");
    } catch {
      // Ignora restricciones de almacenamiento
    }
  }, [isDark]);

  // Respetar prefers-reduced-motion y limpiar timers al desmontar
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(Boolean(mq?.matches));
    update();
    mq?.addEventListener("change", update);

    return () => {
      mq?.removeEventListener("change", update);
      if (bubbleTimeoutRef.current) clearTimeout(bubbleTimeoutRef.current);
      if (moodTimeoutRef.current) clearTimeout(moodTimeoutRef.current);
      if (coolTimeoutRef.current) clearTimeout(coolTimeoutRef.current);
    };
  }, []);

  // Cerrar menú de simulación al hacer clic fuera (solo visible en modo mock)
  useEffect(() => {
    if (!simMenuOpen) return undefined;
    const handleOutside = (e: MouseEvent) => {
      if (
        simMenuRef.current &&
        !simMenuRef.current.contains(e.target as Node)
      ) {
        setSimMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [simMenuOpen]);

  // Mensajes periódicos discretos de la mascota
  useEffect(() => {
    if (reducedMotion) return undefined;
    const initial = setTimeout(() => {
      showBubble(
        defaultCool ? "Hoy vine con gafas" : "Pregunta lo que quieras",
        3200,
      );
    }, 2600);
    const interval = setInterval(() => {
      if (chat.isLoading || chat.input.length > 0) return;
      const random =
        MASCOT_QUIPS[Math.floor(Math.random() * MASCOT_QUIPS.length)];
      showBubble(random, 2800);
    }, 20000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [
    reducedMotion,
    chat.isLoading,
    chat.input.length,
    showBubble,
    defaultCool,
  ]);

  const handleNewChat = () => {
    chat.resetChat();
    setMascotMood("idle");
    showBubble("Nueva charla lista", 2000);
  };

  const handleMascotInteract = () => {
    mascotClicksRef.current += 1;
    const toggleCool = mascotClicksRef.current % 3 === 0;
    if (coolTimeoutRef.current) clearTimeout(coolTimeoutRef.current);

    if (toggleCool) {
      setMascotMood("happy");
      if (defaultCool) {
        setMascotCool(false);
        showBubble("¡Hola sin gafas!", 2800);
        coolTimeoutRef.current = setTimeout(() => setMascotCool(true), 3600);
      } else {
        setMascotCool(true);
        showBubble("Modo código pro", 2800);
        coolTimeoutRef.current = setTimeout(() => setMascotCool(false), 3600);
      }
    } else {
      setMascotCool(defaultCool);
      setMascotMood("happy");
      showBubble("¡Hola!", 2400);
    }
    if (moodTimeoutRef.current) clearTimeout(moodTimeoutRef.current);
    moodTimeoutRef.current = setTimeout(() => setMascotMood("idle"), 1400);
  };

  const displayName = chat.profile?.name || FALLBACK_DISPLAY_NAME;

  return (
    <div
      className="relative h-[100dvh] w-full flex flex-col overflow-hidden font-sans transition-colors duration-300"
      style={{
        backgroundColor: isDark ? "#0A0A0C" : "#FAF8F8",
        color: isDark ? "#F4F1F1" : "#171516",
      }}
    >
      <CanvasBackground isDark={isDark} reducedMotion={reducedMotion} />

      <div className="relative z-10 flex flex-col flex-1 min-h-0">
        <PortfolioHeader
          name={displayName}
          isDark={isDark}
          hasMessages={chat.hasMessages}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onOpenHowItWorks={() => setHowItWorksOpen(true)}
          onNewChat={handleNewChat}
        />

        <ChatPanel
          displayName={displayName}
          isDark={isDark}
          reducedMotion={reducedMotion}
          messages={chat.messages}
          chips={chat.chips}
          profileError={chat.profileError}
          input={chat.input}
          onInputChange={chat.setInput}
          isLoading={chat.isLoading}
          hasMessages={chat.hasMessages}
          latestAssistantId={chat.latestAssistantId}
          onSendMessage={() => {
            void chat.sendMessage();
          }}
          onSelectChip={(chip) => {
            void chat.selectChip(chip);
          }}
          onFeedback={(msgId, requestId, helpful) => {
            void chat.sendFeedback(msgId, requestId, helpful);
          }}
          onRetry={chat.retry}
          mascotMood={mascotMood}
          mascotBubble={mascotBubble}
          mascotCool={mascotCool}
          onMascotInteract={handleMascotInteract}
        />

        {/* Simulador discreto visible únicamente cuando VITE_ENABLE_MOCK_API=true */}
        {IS_MOCK_API && (
          <footer className="shrink-0 w-full max-w-3xl mx-auto px-3 sm:px-4 pb-2.5 flex items-center justify-end">
            <div ref={simMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setSimMenuOpen((prev) => !prev)}
                aria-expanded={simMenuOpen}
                className="btn-tactile inline-flex items-center gap-1.5 px-2 py-1 rounded-md font-mono text-[10px] opacity-65 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B]"
                style={{ color: isDark ? "#A0989A" : "#655D5F" }}
              >
                <SlidersHorizontalIcon size={11} />
                <span>
                  Estado API:{" "}
                  {chat.simulationMode === "auto"
                    ? "normal"
                    : chat.simulationMode}
                </span>
              </button>

              {simMenuOpen && (
                <div
                  className="absolute bottom-full right-0 mb-1.5 w-48 rounded-xl border p-1.5 shadow-2xl animate-modal-in z-40"
                  style={{
                    backgroundColor: isDark ? "#16161B" : "#FFFFFF",
                    borderColor: isDark ? "#2C2A32" : "#DFD7D7",
                  }}
                >
                  <p
                    className="px-2 py-1 font-mono text-[9px] uppercase tracking-wider"
                    style={{ color: isDark ? "#7E7678" : "#7E7577" }}
                  >
                    Simular estados de API
                  </p>
                  {SIMULATION_OPTIONS.map((opt) => {
                    const active = chat.simulationMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          chat.setSimulationMode(opt.id);
                          setSimMenuOpen(false);
                        }}
                        className="btn-tactile w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left font-mono text-[11px] transition-colors"
                        style={{
                          backgroundColor: active
                            ? isDark
                              ? "rgba(201, 59, 59, 0.14)"
                              : "rgba(158, 38, 38, 0.08)"
                            : "transparent",
                          color: active
                            ? isDark
                              ? "#E36B6B"
                              : "#9E2626"
                            : isDark
                              ? "#C8C0C0"
                              : "#3C3636",
                        }}
                      >
                        <span>{opt.label}</span>
                        {active && <CheckIcon size={12} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </footer>
        )}
      </div>

      <HowItWorksModal
        isOpen={howItWorksOpen}
        displayName={displayName}
        onClose={() => setHowItWorksOpen(false)}
        isDark={isDark}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PortfolioWorkspace />
    </ErrorBoundary>
  );
}
