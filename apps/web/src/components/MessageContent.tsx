import { useState } from "react";
import { getProjectsForEntryIds, type ProjectShowcase } from "../data/projects";
import { ArrowUpRightIcon, ExpandIcon } from "./Icons";
import { LinkifiedText } from "./LinkifiedText";
import { ProjectImageDialog } from "./ProjectImageDialog";

interface MessageContentProps {
  content: string;
  entryIds?: readonly string[];
  isDark: boolean;
}

interface ProjectRowProps {
  project: ProjectShowcase;
  isDark: boolean;
}

type MessageSegment =
  | { kind: "text"; key: string; text: string }
  | { kind: "project"; key: string; project: ProjectShowcase };

function splitBlocks(content: string): string[] {
  return content
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter(Boolean);
}

function normalize(value: string): string {
  return value.toLocaleLowerCase("es");
}

function blockMentionsProject(
  block: string,
  project: ProjectShowcase,
): boolean {
  return (
    block.includes(project.url) ||
    normalize(block).includes(normalize(project.name))
  );
}

function startsWithProjectName(block: string, project: ProjectShowcase) {
  return normalize(block.trimStart()).startsWith(normalize(project.name));
}

function buildSegments(
  content: string,
  entryIds: readonly string[] | undefined,
): MessageSegment[] {
  const blocks = splitBlocks(content);
  const projects = getProjectsForEntryIds(entryIds);
  const claimed = new Set<string>();
  const segments: MessageSegment[] = [];

  blocks.forEach((block, blockIndex) => {
    const matches = projects.filter(
      (project) =>
        !claimed.has(project.id) && blockMentionsProject(block, project),
    );

    if (matches.length === 0) {
      segments.push({
        kind: "text",
        key: `text-${blockIndex}`,
        text: block,
      });
      return;
    }

    if (matches.length > 1) {
      const lines = block
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean);

      lines.forEach((line, lineIndex) => {
        const project = projects.find(
          (candidate) =>
            !claimed.has(candidate.id) && blockMentionsProject(line, candidate),
        );

        if (project) {
          claimed.add(project.id);
          segments.push({
            kind: "project",
            key: `project-${project.id}-${blockIndex}-${lineIndex}`,
            project,
          });
          return;
        }

        segments.push({
          kind: "text",
          key: `text-${blockIndex}-${lineIndex}`,
          text: line,
        });
      });
      return;
    }

    const project = matches[0];
    claimed.add(project.id);

    if (!startsWithProjectName(block, project)) {
      segments.push({
        kind: "text",
        key: `text-${blockIndex}`,
        text: block,
      });
    }

    segments.push({
      kind: "project",
      key: `project-${project.id}-${blockIndex}`,
      project,
    });
  });

  const citedEntryIds = new Set(entryIds ?? []);
  const leftovers = projects.filter((project) => {
    if (claimed.has(project.id)) return false;
    return claimed.size === 0 || citedEntryIds.has(project.entryId);
  });

  leftovers.forEach((project) => {
    segments.push({
      kind: "project",
      key: `project-fallback-${project.id}`,
      project,
    });
  });

  return segments;
}

function ProjectRow({ project, isDark }: ProjectRowProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <article
      aria-label={project.name}
      className="flex flex-col sm:flex-row sm:items-start gap-3 rounded-xl border p-2.5 sm:p-3"
      style={{
        borderColor: isDark ? "#2C2931" : "#E4DCDC",
        backgroundColor: isDark
          ? "rgba(22, 22, 27, 0.72)"
          : "rgba(248, 245, 245, 0.85)",
      }}
    >
      {!imageFailed && (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          aria-label={`Ampliar captura de ${project.name}`}
          aria-haspopup="dialog"
          className="group relative block shrink-0 cursor-zoom-in overflow-hidden rounded-lg border p-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B] sm:w-44"
          style={{ borderColor: isDark ? "#35313A" : "#DED5D5" }}
        >
          <img
            src={project.image.src}
            alt={project.image.alt}
            width={project.image.width}
            height={project.image.height}
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="block w-full h-auto aspect-[16/9] object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/55 text-white opacity-90 transition-opacity duration-200 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100"
          >
            <ExpandIcon size={13} />
          </span>
        </button>
      )}

      {isExpanded && !imageFailed && (
        <ProjectImageDialog
          project={project}
          isDark={isDark}
          onClose={() => setIsExpanded(false)}
        />
      )}

      <div className="min-w-0 flex-1 space-y-1.5">
        <h4
          className="text-[15px] sm:text-base font-semibold leading-snug"
          style={{ color: isDark ? "#F4F1F1" : "#171516" }}
        >
          {project.name}
        </h4>

        <p
          className="text-[15px] sm:text-base leading-relaxed whitespace-pre-wrap break-words"
          style={{ color: isDark ? "#EAE4E4" : "#1E1A1A" }}
        >
          {project.description}
        </p>

        <a
          href={project.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[13px] sm:text-sm font-medium underline underline-offset-2 decoration-1 hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B] rounded-sm"
          style={{ color: isDark ? "#E36B6B" : "#9E2626" }}
        >
          <span>Abrir {project.name}</span>
          <ArrowUpRightIcon size={13} />
        </a>
      </div>
    </article>
  );
}

export function MessageContent({
  content,
  entryIds,
  isDark,
}: MessageContentProps) {
  const segments = buildSegments(content, entryIds);

  return (
    <div className="space-y-2.5">
      {segments.map((segment) => {
        if (segment.kind === "project") {
          return (
            <ProjectRow
              key={segment.key}
              project={segment.project}
              isDark={isDark}
            />
          );
        }

        return (
          <p
            key={segment.key}
            className="text-[15px] sm:text-base leading-relaxed whitespace-pre-wrap break-words"
            style={{ color: isDark ? "#EAE4E4" : "#1E1A1A" }}
          >
            <LinkifiedText text={segment.text} isDark={isDark} />
          </p>
        );
      })}
    </div>
  );
}
