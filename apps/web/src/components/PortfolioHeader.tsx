import { HelpCircleIcon, MoonIcon, RotateCcwIcon, SunIcon } from "./Icons";

interface PortfolioHeaderProps {
  name: string;
  isDark: boolean;
  hasMessages: boolean;
  onToggleTheme: () => void;
  onOpenHowItWorks: () => void;
  onNewChat: () => void;
}

export function PortfolioHeader({
  name,
  isDark,
  hasMessages,
  onToggleTheme,
  onOpenHowItWorks,
  onNewChat,
}: PortfolioHeaderProps) {
  return (
    <header
      className="shrink-0 w-full border-b backdrop-blur-md animate-enter-down"
      style={{
        borderColor: isDark
          ? "rgba(255, 255, 255, 0.06)"
          : "rgba(23, 21, 22, 0.07)",
        backgroundColor: isDark
          ? "rgba(10, 10, 12, 0.72)"
          : "rgba(250, 248, 248, 0.78)",
      }}
    >
      <div className="w-full max-w-3xl mx-auto px-3 sm:px-4 h-16 flex items-center justify-between gap-3">
        <h1
          className="text-base sm:text-xl font-bold tracking-tight truncate min-w-0"
          style={{ color: isDark ? "#F4F1F1" : "#171516" }}
        >
          {name}
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          {hasMessages && (
            <button
              type="button"
              onClick={onNewChat}
              aria-label="Iniciar nueva charla"
              title="Nueva charla"
              className="btn-tactile inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs sm:text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B]"
              style={{
                borderColor: isDark ? "#27262C" : "#E2DADA",
                backgroundColor: isDark ? "#141418" : "#FFFFFF",
                color: isDark ? "#D8D0D0" : "#4E4646",
              }}
            >
              <RotateCcwIcon size={14} className="btn-icon-spin" />
              <span className="hidden sm:inline">Nueva charla</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenHowItWorks}
            aria-label="Cómo funciona este chat"
            className="btn-tactile inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs sm:text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B]"
            style={{
              borderColor: isDark ? "#27262C" : "#E2DADA",
              backgroundColor: isDark ? "#141418" : "#FFFFFF",
              color: isDark ? "#D8D0D0" : "#4E4646",
            }}
          >
            <HelpCircleIcon size={14} />
            <span className="hidden sm:inline">Cómo funciona</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
            }
            title={isDark ? "Modo claro" : "Modo oscuro"}
            className="btn-tactile inline-flex items-center justify-center w-9 h-9 rounded-lg border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B]"
            style={{
              borderColor: isDark ? "#27262C" : "#E2DADA",
              backgroundColor: isDark ? "#141418" : "#FFFFFF",
              color: isDark ? "#D8D0D0" : "#4E4646",
            }}
          >
            {isDark ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          </button>
        </div>
      </div>
    </header>
  );
}
