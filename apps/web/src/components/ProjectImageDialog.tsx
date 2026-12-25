import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ProjectShowcase } from "../data/projects";
import { ArrowUpRightIcon, XIcon } from "./Icons";

interface ProjectImageDialogProps {
  project: ProjectShowcase;
  isDark: boolean;
  onClose: () => void;
}

export function ProjectImageDialog({
  project,
  isDark,
  onClose,
}: ProjectImageDialogProps) {
  const [useFallback, setUseFallback] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 animate-modal-backdrop"
      style={{
        backgroundColor: "rgba(8, 8, 10, 0.86)",
        backdropFilter: "blur(6px)",
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`project-dialog-title-${project.id}`}
        className="relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border shadow-2xl animate-modal-in"
        style={{
          backgroundColor: isDark ? "#121216" : "#FFFFFF",
          borderColor: isDark ? "#2C2931" : "#E4DCDC",
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: isDark ? "#242329" : "#EAE3E3" }}
        >
          <h3
            id={`project-dialog-title-${project.id}`}
            className="text-base font-semibold leading-snug"
            style={{ color: isDark ? "#F4F1F1" : "#171516" }}
          >
            {project.name}
          </h3>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar imagen ampliada"
            className="btn-tactile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B]"
            style={{
              borderColor: isDark ? "#2B2A30" : "#DFD7D7",
              backgroundColor: isDark ? "#17171B" : "#F8F5F5",
              color: isDark ? "#D8D1D3" : "#3B3436",
            }}
          >
            <XIcon size={15} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-black/35 p-2 sm:p-4">
          <img
            src={useFallback ? project.image.src : project.image.fullSrc}
            alt={project.image.alt}
            width={project.image.width}
            height={project.image.height}
            decoding="async"
            onError={() => setUseFallback(true)}
            className="block max-h-[68vh] w-auto max-w-full rounded-lg object-contain shadow-2xl sm:max-h-[72vh]"
          />
        </div>

        <div
          className="flex shrink-0 flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          style={{ borderColor: isDark ? "#242329" : "#EAE3E3" }}
        >
          <p
            className="text-sm leading-relaxed"
            style={{ color: isDark ? "#B7B0B2" : "#564E50" }}
          >
            {project.description}
          </p>
          <a
            href={project.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-sm font-medium underline underline-offset-2 decoration-1 hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B] rounded-sm"
            style={{ color: isDark ? "#E36B6B" : "#9E2626" }}
          >
            <span>Abrir {project.name}</span>
            <ArrowUpRightIcon size={13} />
          </a>
        </div>
      </div>
    </div>,
    document.body,
  );
}
