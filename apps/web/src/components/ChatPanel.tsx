import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  MAX_CHARS,
  STATUS_META,
  type ChatMessage,
  type MascotMood,
  type RetryPayload,
  type SuggestedChipDto,
} from "../types/api";
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  CheckIcon,
  ClockIcon,
  InfoIcon,
  RotateCcwIcon,
  SendIcon,
  ShieldAlertIcon,
  SparklesIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "./Icons";
import { LoadingIndicator } from "./LoadingIndicator";
import { LinkifiedText } from "./LinkifiedText";
import { PixelMascot } from "./PixelMascot";
import { SuggestedChips } from "./SuggestedChips";
import { ZambranoLabel } from "./ZambranoLabel";

interface MessageBubbleProps {
  message: ChatMessage;
  isDark: boolean;
  isLatest: boolean;
  onFeedback: (msgId: string, requestId: string, helpful: boolean) => void;
  onRetry: (payload: RetryPayload) => void;
}

function MessageBubble({
  message,
  isDark,
  isLatest,
  onFeedback,
  onRetry,
}: MessageBubbleProps) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end animate-msg-in">
        <div
          className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-[14px] leading-relaxed border whitespace-pre-wrap break-words"
          style={{
            backgroundColor: isDark ? "#1A191D" : "#F3EEEE",
            borderColor: isDark ? "#2E2B31" : "#DFD7D7",
            color: isDark ? "#F4F1F1" : "#171516",
          }}
        >
          {message.content}
        </div>
      </div>
    );
  }

  const status = message.status || "answered";
  const meta = STATUS_META[status];
  const canRetry = status === "expired" || status === "network_error";
  const showFeedback =
    Boolean(message.requestId) &&
    (status === "answered" ||
      status === "chip_direct" ||
      status === "degraded");

  const callout = (() => {
    if (status === "degraded" || status === "expired") {
      return {
        borderColor: isDark
          ? "rgba(202, 148, 56, 0.32)"
          : "rgba(180, 120, 24, 0.32)",
        backgroundColor: isDark
          ? "rgba(202, 148, 56, 0.08)"
          : "rgba(180, 120, 24, 0.07)",
        color: isDark ? "#E5BC74" : "#8A5B10",
        Icon: status === "expired" ? ClockIcon : AlertTriangleIcon,
      };
    }
    if (status === "filtered" || status === "network_error") {
      return {
        borderColor: isDark
          ? "rgba(201, 59, 59, 0.35)"
          : "rgba(158, 38, 38, 0.28)",
        backgroundColor: isDark
          ? "rgba(179, 58, 58, 0.09)"
          : "rgba(158, 38, 38, 0.06)",
        color: isDark ? "#DE6C6C" : "#9E2626",
        Icon: status === "filtered" ? ShieldAlertIcon : AlertTriangleIcon,
      };
    }
    if (status === "no_answer") {
      return {
        borderColor: isDark ? "#2B2B33" : "#DFD8D8",
        backgroundColor: isDark ? "#16161A" : "#F4F1F1",
        color: isDark ? "#B7B0B2" : "#564E50",
        Icon: InfoIcon,
      };
    }
    return null;
  })();

  return (
    <div
      className="relative flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3 animate-msg-in rounded-xl px-2 py-2 -mx-2"
      style={{
        backgroundImage: isLatest
          ? isDark
            ? "radial-gradient(ellipse 260px 64px at 56px 18px, rgba(196, 48, 48, 0.055), transparent 72%)"
            : "radial-gradient(ellipse 260px 64px at 56px 18px, rgba(158, 38, 38, 0.03), transparent 72%)"
          : "none",
      }}
    >
      <ZambranoLabel isDark={isDark} mode={isLatest ? "fresh" : "idle"} />

      <div className="flex-1 min-w-0 space-y-2.5">
        {status === "chip_direct" && (
          <div
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[10px]"
            style={{
              borderColor: isDark
                ? "rgba(201, 59, 59, 0.28)"
                : "rgba(158, 38, 38, 0.24)",
              backgroundColor: isDark
                ? "rgba(201, 59, 59, 0.09)"
                : "rgba(158, 38, 38, 0.06)",
              color: isDark ? "#D96464" : "#9E2626",
            }}
          >
            <SparklesIcon size={10} />
            <span>{meta.label}</span>
          </div>
        )}

        <p
          className="text-[14px] leading-relaxed whitespace-pre-wrap break-words"
          style={{ color: isDark ? "#EAE4E4" : "#1E1A1A" }}
        >
          <LinkifiedText text={message.content} isDark={isDark} />
        </p>

        {(callout || message.note) && status !== "chip_direct" && (
          <div
            className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed"
            role={status === "network_error" ? "alert" : undefined}
            style={
              callout
                ? {
                    borderColor: callout.borderColor,
                    backgroundColor: callout.backgroundColor,
                    color: callout.color,
                  }
                : {
                    borderColor: isDark ? "#27272E" : "#E2DADA",
                    backgroundColor: isDark ? "#16161A" : "#F4F1F1",
                    color: isDark ? "#A49C9E" : "#5E5658",
                  }
            }
          >
            {callout && <callout.Icon size={14} className="mt-0.5 shrink-0" />}
            <div className="space-y-1 min-w-0">
              {callout && (
                <span className="font-mono text-[10px] uppercase tracking-wider font-semibold block">
                  {meta.label}
                  {message.lowConfidence ? " · Baja confianza" : ""}
                </span>
              )}
              {message.note && <p>{message.note}</p>}

              {status === "no_answer" && message.unansweredStatus && (
                <p
                  className="flex items-center gap-1.5 pt-0.5 font-mono text-[10px]"
                  style={{
                    color:
                      message.unansweredStatus === "saved"
                        ? isDark
                          ? "#6CC696"
                          : "#1C7C47"
                        : message.unansweredStatus === "error"
                          ? isDark
                            ? "#DE6C6C"
                            : "#9E2626"
                          : isDark
                            ? "#9E9698"
                            : "#655D5F",
                  }}
                >
                  {message.unansweredStatus === "saved" && (
                    <CheckIcon size={11} />
                  )}
                  {message.unansweredStatus === "error" && (
                    <AlertTriangleIcon size={11} />
                  )}
                  <span>
                    {message.unansweredStatus === "saving"
                      ? "Registrando pregunta en la base de datos..."
                      : message.unansweredStatus === "saved"
                        ? "Pregunta registrada para revisión."
                        : "No se pudo registrar la pregunta en este momento."}
                  </span>
                </p>
              )}
            </div>
          </div>
        )}

        {canRetry && message.retryPayload && (
          <div>
            <button
              type="button"
              onClick={() =>
                message.retryPayload && onRetry(message.retryPayload)
              }
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B]"
              style={{
                borderColor: isDark
                  ? "rgba(201, 59, 59, 0.35)"
                  : "rgba(158, 38, 38, 0.3)",
                backgroundColor: isDark ? "#191617" : "#FFFFFF",
                color: isDark ? "#E36B6B" : "#9E2626",
              }}
            >
              <RotateCcwIcon size={12} className="btn-icon-spin" />
              <span>Reintentar consulta</span>
            </button>
          </div>
        )}

        {showFeedback && message.requestId && (
          <div className="flex items-center justify-end gap-1.5 pt-0.5">
            {message.feedback ? (
              <span
                className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-full animate-msg-in"
                style={{
                  backgroundColor:
                    message.feedback === "up"
                      ? isDark
                        ? "rgba(94, 194, 138, 0.12)"
                        : "rgba(22, 130, 74, 0.09)"
                      : isDark
                        ? "rgba(186, 178, 180, 0.1)"
                        : "rgba(94, 86, 88, 0.08)",
                  color:
                    message.feedback === "up"
                      ? isDark
                        ? "#6CC696"
                        : "#1C7C47"
                      : isDark
                        ? "#ABA3A5"
                        : "#5E5658",
                }}
              >
                <CheckIcon size={11} />
                <span>
                  {message.feedback === "up"
                    ? "Gracias por tu valoración"
                    : "Anotado, gracias por avisar"}
                </span>
              </span>
            ) : (
              <>
                <span
                  className="text-[11px] mr-0.5"
                  style={{ color: isDark ? "#787173" : "#776F71" }}
                >
                  ¿Útil?
                </span>
                <button
                  type="button"
                  disabled={Boolean(message.feedbackPending)}
                  onClick={() =>
                    message.requestId &&
                    onFeedback(message.id, message.requestId, true)
                  }
                  aria-label="Marcar respuesta como útil"
                  className="btn-tactile inline-flex items-center justify-center w-7 h-7 rounded-md border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B] disabled:opacity-50"
                  style={{
                    borderColor: isDark ? "#27272E" : "#E2DADA",
                    backgroundColor: isDark ? "#151519" : "#FFFFFF",
                    color: isDark ? "#ABA3A5" : "#5E5658",
                  }}
                >
                  <ThumbsUpIcon size={12} />
                </button>
                <button
                  type="button"
                  disabled={Boolean(message.feedbackPending)}
                  onClick={() =>
                    message.requestId &&
                    onFeedback(message.id, message.requestId, false)
                  }
                  aria-label="Marcar respuesta como no útil"
                  className="btn-tactile inline-flex items-center justify-center w-7 h-7 rounded-md border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B] disabled:opacity-50"
                  style={{
                    borderColor: isDark ? "#27272E" : "#E2DADA",
                    backgroundColor: isDark ? "#151519" : "#FFFFFF",
                    color: isDark ? "#ABA3A5" : "#5E5658",
                  }}
                >
                  <ThumbsDownIcon size={12} />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface ChatPanelProps {
  displayName: string;
  isDark: boolean;
  reducedMotion: boolean;
  messages: ChatMessage[];
  chips: SuggestedChipDto[];
  profileError: string | null;
  input: string;
  onInputChange: (value: string) => void;
  isLoading: boolean;
  hasMessages: boolean;
  latestAssistantId: string | null;
  onSendMessage: () => void;
  onSelectChip: (chip: SuggestedChipDto) => void;
  onFeedback: (msgId: string, requestId: string, helpful: boolean) => void;
  onRetry: (payload: RetryPayload) => void;
  mascotMood: MascotMood;
  mascotBubble: string;
  mascotCool: boolean;
  onMascotInteract: () => void;
}

export function ChatPanel({
  displayName,
  isDark,
  reducedMotion,
  messages,
  chips,
  profileError,
  input,
  onInputChange,
  isLoading,
  hasMessages,
  latestAssistantId,
  onSendMessage,
  onSelectChip,
  onFeedback,
  onRetry,
  mascotMood,
  mascotBubble,
  mascotCool,
  onMascotInteract,
}: ChatPanelProps) {
  const [showScrollDown, setShowScrollDown] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [input]);

  const scrollToBottom = useCallback(
    (instant = false) => {
      const container = messagesContainerRef.current;
      if (!container) return;
      container.scrollTo({
        top: container.scrollHeight,
        behavior: instant || reducedMotion ? "auto" : "smooth",
      });
    },
    [reducedMotion],
  );

  useEffect(() => {
    if (hasMessages || isLoading) {
      scrollToBottom();
    }
  }, [messages.length, isLoading, hasMessages, scrollToBottom]);

  const handleChatScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distance > 110);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSendMessage();
    }
  };

  const charCount = input.length;
  const canSend =
    input.trim().length > 0 && charCount <= MAX_CHARS && !isLoading;

  return (
    <main className="flex-1 min-h-0 w-full max-w-3xl mx-auto px-3 sm:px-4 pt-4 sm:pt-6 pb-3 sm:pb-4 flex flex-col animate-panel-in">
      <PixelMascot
        mood={mascotMood}
        bubbleText={mascotBubble}
        onInteract={onMascotInteract}
        reducedMotion={reducedMotion}
        isDark={isDark}
        forceCool={mascotCool}
      />

      <section
        aria-label="Conversación del portafolio"
        className="relative flex-1 min-h-0 flex flex-col rounded-2xl border overflow-hidden shadow-2xl transition-colors duration-300"
        style={{
          backgroundColor: isDark
            ? "rgba(18, 18, 21, 0.92)"
            : "rgba(255, 255, 255, 0.94)",
          borderColor: isDark ? "#26262C" : "#E2DADA",
          boxShadow: isDark
            ? "0 24px 60px -24px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.02)"
            : "0 20px 50px -26px rgba(23, 21, 22, 0.16)",
        }}
      >
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={messagesContainerRef}
            onScroll={handleChatScroll}
            aria-live="polite"
            aria-busy={isLoading}
            className={`flex-1 min-h-0 overflow-y-auto scrollbar-hide px-4 sm:px-6 ${
              hasMessages
                ? "py-5 space-y-5 chat-scroll-mask"
                : "py-6 flex items-center justify-center"
            }`}
          >
            {!hasMessages ? (
              <div className="w-full text-center space-y-6 my-auto">
                <div className="space-y-2 max-w-md mx-auto">
                  <h2
                    className="text-xl sm:text-2xl font-bold tracking-tight"
                    style={{ color: isDark ? "#F4F1F1" : "#171516" }}
                  >
                    Pregunta sobre su perfil
                  </h2>
                  <p
                    className="text-[13px] sm:text-sm leading-relaxed"
                    style={{ color: isDark ? "#9E9698" : "#655D5F" }}
                  >
                    Experiencia, stack técnico, proyectos o disponibilidad de
                    Juan David para etapa práctica.
                  </p>
                </div>

                {profileError && (
                  <p
                    role="status"
                    className="text-xs font-mono max-w-md mx-auto"
                    style={{ color: isDark ? "#E5BC74" : "#8A5B10" }}
                  >
                    {profileError}
                  </p>
                )}

                <SuggestedChips
                  chips={chips}
                  onSelect={onSelectChip}
                  disabled={isLoading}
                  layout="grid"
                  isDark={isDark}
                />
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    isDark={isDark}
                    isLatest={msg.id === latestAssistantId}
                    onFeedback={onFeedback}
                    onRetry={onRetry}
                  />
                ))}

                {isLoading && <LoadingIndicator isDark={isDark} />}
              </>
            )}
          </div>

          {hasMessages && showScrollDown && (
            <button
              type="button"
              onClick={() => scrollToBottom()}
              aria-label="Ir al último mensaje"
              className="btn-tactile animate-scroll-float absolute bottom-3 left-1/2 z-20 inline-flex items-center justify-center w-8 h-8 rounded-full border shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B]"
              style={{
                backgroundColor: isDark ? "#1A191E" : "#FFFFFF",
                borderColor: isDark ? "#343038" : "#DDD4D4",
                color: isDark ? "#E8E0E0" : "#2A2323",
              }}
            >
              <ArrowDownIcon size={14} />
            </button>
          )}
        </div>

        <div
          className="shrink-0 border-t px-3 sm:px-5 py-3 sm:py-3.5 space-y-2.5"
          style={{
            borderColor: isDark ? "#242329" : "#EAE3E3",
            backgroundColor: isDark
              ? "rgba(14, 14, 17, 0.88)"
              : "rgba(252, 250, 250, 0.92)",
          }}
        >
          {hasMessages && chips.length > 0 && (
            <SuggestedChips
              chips={chips}
              onSelect={onSelectChip}
              disabled={isLoading}
              layout="row"
              isDark={isDark}
            />
          )}

          <div
            className="flex items-end gap-2 rounded-xl border px-3 py-2 transition-colors duration-200 focus-within:border-[#C93B3B]/70"
            style={{
              backgroundColor: isDark ? "#0D0D10" : "#FFFFFF",
              borderColor: isDark ? "#2B2A30" : "#DFD7D7",
            }}
          >
            <label htmlFor="portfolio-chat-input" className="sr-only">
              Escribe una pregunta sobre el perfil de {displayName}
            </label>
            <textarea
              id="portfolio-chat-input"
              ref={textareaRef}
              rows={1}
              maxLength={MAX_CHARS}
              value={input}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Escribe una pregunta sobre su experiencia o proyectos..."
              className="flex-1 min-w-0 resize-none bg-transparent text-[14px] leading-relaxed focus:outline-none scrollbar-hide placeholder:opacity-55"
              style={{ color: isDark ? "#F4F1F1" : "#171516" }}
            />

            <div className="flex items-center gap-2 shrink-0 pb-0.5">
              <span
                className="font-mono text-[10px] tabular-nums select-none"
                aria-live="polite"
                style={{
                  color:
                    charCount >= MAX_CHARS
                      ? isDark
                        ? "#DE6C6C"
                        : "#9E2626"
                      : charCount > 440
                        ? isDark
                          ? "#E5BC74"
                          : "#8A5B10"
                        : isDark
                          ? "#6C6668"
                          : "#8A8183",
                }}
              >
                {charCount}/{MAX_CHARS}
              </span>

              <button
                type="button"
                disabled={!canSend}
                onClick={onSendMessage}
                aria-label="Enviar mensaje"
                className="btn-tactile btn-send-sweep inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#C93B3B]"
                style={{
                  backgroundColor: isDark ? "#B33A3A" : "#9E2626",
                }}
              >
                <SendIcon size={13} />
                <span className="hidden sm:inline">Enviar</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
