import type {
  KnowledgeCategory,
  KnowledgeLevel,
} from "../src/domain/model/KnowledgeEntry";

export const KB_CATEGORIES = [
  "perfil",
  "disponibilidad",
  "stack",
  "buenas_practicas",
  "proyectos",
  "formacion",
  "proceso",
] as const satisfies readonly KnowledgeCategory[];

export const KB_LEVELS = [
  "dominio",
  "aprendiendo",
  "no_lo_he_trabajado",
] as const satisfies readonly KnowledgeLevel[];

export const LONG_ANSWER_WARNING_CHARS = 2000;

export type EntryStatus = "draft" | "published";

export interface ParsedKnowledgeEntry {
  id: string;
  category: KnowledgeCategory;
  level: KnowledgeLevel;
  tags: string[];
  aliases: string[];
  updatedAt: string;
  validUntil?: string;
  status: EntryStatus;
  question: { es: string; en?: string };
  answer: { es: string; en?: string };
  line: number;
  entryIndex: number;
  aliasLine?: number;
  answerLine?: number;
}

export interface KbIssue {
  line: number;
  entryIndex?: number;
  entryId?: string;
  message: string;
}

export interface KbWarning {
  line: number;
  entryIndex?: number;
  entryId?: string;
  message: string;
}

export interface KbParseResult {
  entries: ParsedKnowledgeEntry[];
  errors: KbIssue[];
  warnings: KbWarning[];
}

export interface KbSummary {
  total: number;
  ids: string[];
  categories: Record<string, number>;
  statuses: Record<string, number>;
}

type SectionKey = "questionEs" | "answerEs" | "questionEn" | "answerEn";
type FieldKey =
  | "id"
  | "category"
  | "level"
  | "tags"
  | "aliases"
  | "updatedAt"
  | "validUntil"
  | "status";

const SECTION_HEADERS: Record<string, SectionKey> = {
  "PREGUNTA:": "questionEs",
  "RESPUESTA:": "answerEs",
  "PREGUNTA_EN:": "questionEn",
  "RESPUESTA_EN:": "answerEn",
};

const FIELD_KEYS: Record<string, FieldKey> = {
  id: "id",
  categoria: "category",
  category: "category",
  nivel: "level",
  level: "level",
  tags: "tags",
  alias: "aliases",
  aliases: "aliases",
  actualizado: "updatedAt",
  updatedat: "updatedAt",
  updated_at: "updatedAt",
  vence: "validUntil",
  validuntil: "validUntil",
  valid_until: "validUntil",
  estado: "status",
  status: "status",
};

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function lineText(lines: string[], index: number): string {
  return lines[index] ?? "";
}

function normalizeAlias(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function isValidIsoDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function sectionBody(
  section: { lines: string[]; line: number } | undefined,
): { text: string; line: number } | undefined {
  if (!section) return undefined;
  let start = 0;
  let end = section.lines.length;
  while (start < end && lineText(section.lines, start).trim() === "") start++;
  while (end > start && lineText(section.lines, end - 1).trim() === "") end--;
  return {
    text: section.lines.slice(start, end).join("\n"),
    line: section.line,
  };
}

function parseBlock(
  lines: string[],
  startIndex: number,
  endIndex: number,
  entryIndex: number,
  seenIds: Map<string, number>,
): { entry?: ParsedKnowledgeEntry; errors: KbIssue[]; warnings: KbWarning[] } {
  const errors: KbIssue[] = [];
  const warnings: KbWarning[] = [];
  const startLineNumber = startIndex + 1;
  const blockLines = lines.slice(startIndex + 1, endIndex);
  const lineOf = (blockIndex: number) => startLineNumber + blockIndex + 1;
  const headerFields = new Map<FieldKey, { value: string; line: number }>();
  let entryId: string | undefined;
  const pushError = (line: number, message: string) => {
    errors.push({ line, entryIndex, entryId, message });
  };

  let firstSectionIndex = blockLines.length;
  for (let index = 0; index < blockLines.length; index++) {
    if (SECTION_HEADERS[lineText(blockLines, index).trim()]) {
      firstSectionIndex = index;
      break;
    }
  }

  for (let index = 0; index < firstSectionIndex; index++) {
    const rawLine = lineText(blockLines, index);
    const trimmed = rawLine.trim();
    const lineNumber = lineOf(index);
    if (trimmed === "" || trimmed.startsWith("#")) continue;

    const fieldMatch = /^([A-Za-z_]+)\s*:\s*(.*)$/.exec(trimmed);
    if (!fieldMatch) {
      pushError(lineNumber, "Cabecera no válida. Usa el formato campo: valor.");
      continue;
    }
    const rawKey = (fieldMatch[1] ?? "").toLowerCase();
    const fieldKey = FIELD_KEYS[rawKey];
    if (!fieldKey) {
      pushError(lineNumber, `Campo desconocido: ${fieldMatch[1] ?? rawKey}.`);
      continue;
    }
    if (headerFields.has(fieldKey)) {
      pushError(lineNumber, `Campo duplicado: ${fieldMatch[1] ?? rawKey}.`);
      continue;
    }
    headerFields.set(fieldKey, {
      value: (fieldMatch[2] ?? "").trim(),
      line: lineNumber,
    });
  }

  const sections = new Map<SectionKey, { lines: string[]; line: number }>();
  let currentSection: SectionKey | undefined;
  let currentLines: string[] = [];
  let currentLine = startLineNumber;
  const finishSection = () => {
    if (!currentSection) return;
    if (sections.has(currentSection)) {
      pushError(currentLine, "Sección duplicada.");
    } else {
      sections.set(currentSection, {
        lines: currentLines,
        line: currentLine,
      });
    }
  };

  for (let index = firstSectionIndex; index < blockLines.length; index++) {
    const trimmed = lineText(blockLines, index).trim();
    const sectionKey = SECTION_HEADERS[trimmed];
    if (sectionKey) {
      finishSection();
      currentSection = sectionKey;
      currentLines = [];
      currentLine = lineOf(index);
    } else if (currentSection) {
      currentLines.push(lineText(blockLines, index));
    }
  }
  finishSection();

  const idField = headerFields.get("id");
  if (!idField) {
    pushError(startLineNumber, "Falta el campo obligatorio id.");
  } else {
    entryId = idField.value;
    if (!ID_PATTERN.test(entryId)) {
      pushError(
        idField.line,
        `id inválido "${entryId}": usa kebab-case en minúsculas, por ejemplo mi-entrada.`,
      );
    } else {
      const previous = seenIds.get(entryId);
      if (previous !== undefined) {
        pushError(
          idField.line,
          `id duplicado "${entryId}": ya aparece en la ficha ${previous}.`,
        );
      } else {
        seenIds.set(entryId, entryIndex);
      }
    }
  }

  const categoryField = headerFields.get("category");
  let category: KnowledgeCategory | undefined;
  if (!categoryField) {
    pushError(startLineNumber, "Falta el campo obligatorio categoria.");
  } else if (
    !KB_CATEGORIES.includes(categoryField.value as KnowledgeCategory)
  ) {
    pushError(
      categoryField.line,
      `Categoría inválida "${categoryField.value}". Usa: ${KB_CATEGORIES.join(", ")}.`,
    );
  } else {
    category = categoryField.value as KnowledgeCategory;
  }

  const levelField = headerFields.get("level");
  let level: KnowledgeLevel | undefined;
  if (!levelField) {
    pushError(startLineNumber, "Falta el campo obligatorio nivel.");
  } else if (!KB_LEVELS.includes(levelField.value as KnowledgeLevel)) {
    pushError(
      levelField.line,
      `Nivel inválido "${levelField.value}". Usa: ${KB_LEVELS.join(", ")}.`,
    );
  } else {
    level = levelField.value as KnowledgeLevel;
  }

  const tagsField = headerFields.get("tags");
  const tags = tagsField
    ? tagsField.value
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean)
    : [];
  if (!tagsField) {
    pushError(startLineNumber, "Falta el campo obligatorio tags.");
  } else if (tags.length === 0) {
    pushError(tagsField.line, "Debe haber al menos un tag.");
  }

  const aliasesField = headerFields.get("aliases");
  const aliases = aliasesField
    ? aliasesField.value
        .split("|")
        .map((alias) => alias.trim())
        .filter(Boolean)
    : [];
  const aliasLine = aliasesField?.line ?? startLineNumber;

  const updatedAtField = headerFields.get("updatedAt");
  let updatedAt: string | undefined;
  if (!updatedAtField) {
    pushError(startLineNumber, "Falta el campo obligatorio actualizado.");
  } else if (!isValidIsoDate(updatedAtField.value)) {
    pushError(
      updatedAtField.line,
      `Fecha inválida "${updatedAtField.value}" en actualizado. Usa YYYY-MM-DD.`,
    );
  } else {
    updatedAt = updatedAtField.value;
  }

  const validUntilField = headerFields.get("validUntil");
  let validUntil: string | undefined;
  if (validUntilField) {
    if (!isValidIsoDate(validUntilField.value)) {
      pushError(
        validUntilField.line,
        `Fecha inválida "${validUntilField.value}" en vence. Usa YYYY-MM-DD.`,
      );
    } else {
      validUntil = validUntilField.value;
    }
  }

  const statusField = headerFields.get("status");
  let status: EntryStatus = "draft";
  if (statusField) {
    if (statusField.value !== "draft" && statusField.value !== "published") {
      pushError(
        statusField.line,
        `Estado inválido "${statusField.value}". Usa draft o published.`,
      );
    } else {
      status = statusField.value;
    }
  }

  const questionEs = sectionBody(sections.get("questionEs"));
  const answerEs = sectionBody(sections.get("answerEs"));
  if (!questionEs || questionEs.text.trim() === "") {
    pushError(
      questionEs?.line ?? startLineNumber,
      "Falta PREGUNTA en español o está vacía.",
    );
  }
  if (!answerEs || answerEs.text.trim() === "") {
    pushError(
      answerEs?.line ?? startLineNumber,
      "Falta RESPUESTA en español o está vacía.",
    );
  }

  const questionEn = sectionBody(sections.get("questionEn"));
  const answerEn = sectionBody(sections.get("answerEn"));
  const hasQuestionEn = Boolean(questionEn?.text.trim());
  const hasAnswerEn = Boolean(answerEn?.text.trim());
  if (hasQuestionEn !== hasAnswerEn) {
    pushError(
      hasQuestionEn
        ? (questionEn?.line ?? startLineNumber)
        : (answerEn?.line ?? startLineNumber),
      "PREGUNTA_EN y RESPUESTA_EN deben incluirse juntas.",
    );
  }

  if (errors.length > 0) return { errors, warnings };

  const entry: ParsedKnowledgeEntry = {
    id: entryId as string,
    category: category as KnowledgeCategory,
    level: level as KnowledgeLevel,
    tags,
    aliases,
    updatedAt: updatedAt as string,
    status,
    question: {
      es: (questionEs as { text: string }).text,
      ...(hasQuestionEn ? { en: (questionEn as { text: string }).text } : {}),
    },
    answer: {
      es: (answerEs as { text: string }).text,
      ...(hasAnswerEn ? { en: (answerEn as { text: string }).text } : {}),
    },
    line: startLineNumber,
    entryIndex,
    aliasLine,
    answerLine: answerEs?.line,
    ...(validUntil ? { validUntil } : {}),
  };

  return { entry, errors, warnings };
}

export function parsePortfolioMarkdown(text: string): KbParseResult {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const entryStarts: number[] = [];
  for (let index = 0; index < lines.length; index++) {
    if (lineText(lines, index).trim() === "=== ENTRADA ===") {
      entryStarts.push(index);
    }
  }

  const errors: KbIssue[] = [];
  const warnings: KbWarning[] = [];
  const firstEntry = entryStarts[0];
  if (firstEntry === undefined) {
    return {
      entries: [],
      errors: [
        {
          line: 1,
          message:
            "No se encontró ninguna ficha. Cada ficha debe empezar con === ENTRADA ===.",
        },
      ],
      warnings: [],
    };
  }

  for (let index = 0; index < firstEntry; index++) {
    const trimmed = lineText(lines, index).trim();
    if (trimmed !== "" && !trimmed.startsWith("#")) {
      errors.push({
        line: index + 1,
        message: "Contenido fuera de una ficha.",
      });
    }
  }

  const entries: ParsedKnowledgeEntry[] = [];
  const seenIds = new Map<string, number>();
  for (let index = 0; index < entryStarts.length; index++) {
    const start = entryStarts[index] as number;
    const end = entryStarts[index + 1] ?? lines.length;
    const result = parseBlock(lines, start, end, index + 1, seenIds);
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    if (result.entry) entries.push(result.entry);
  }

  const aliasOccurrences = new Map<
    string,
    Array<{
      entry: ParsedKnowledgeEntry;
      alias: string;
      line: number;
    }>
  >();
  for (const entry of entries) {
    if (entry.aliases.length === 0) {
      warnings.push({
        line: entry.line,
        entryIndex: entry.entryIndex,
        entryId: entry.id,
        message:
          "Ficha sin alias. Añade formas alternativas de hacer la pregunta.",
      });
    }
    for (const alias of entry.aliases) {
      const normalized = normalizeAlias(alias);
      if (!normalized) continue;
      const occurrences = aliasOccurrences.get(normalized) ?? [];
      occurrences.push({
        entry,
        alias,
        line: entry.aliasLine ?? entry.line,
      });
      aliasOccurrences.set(normalized, occurrences);
    }
    if (entry.answer.es.length > LONG_ANSWER_WARNING_CHARS) {
      warnings.push({
        line: entry.answerLine ?? entry.line,
        entryIndex: entry.entryIndex,
        entryId: entry.id,
        message: `Respuesta muy larga (${entry.answer.es.length} caracteres; se recomiendan menos de ${LONG_ANSWER_WARNING_CHARS}).`,
      });
    }
  }

  for (const occurrences of aliasOccurrences.values()) {
    const distinctEntries = new Map(
      occurrences.map((occurrence) => [occurrence.entry.id, occurrence]),
    );
    if (distinctEntries.size < 2) continue;
    const ids = [...distinctEntries.keys()].join(", ");
    const second = occurrences[1] ?? occurrences[0];
    warnings.push({
      line: second?.line ?? 1,
      entryIndex: second?.entry.entryIndex,
      entryId: second?.entry.id,
      message: `Alias repetido entre fichas distintas: "${second?.alias ?? ""}" (${ids}).`,
    });
  }

  errors.sort((left, right) => left.line - right.line);
  warnings.sort((left, right) => left.line - right.line);
  return { entries, errors, warnings };
}

export function summarizeEntries(entries: ParsedKnowledgeEntry[]): KbSummary {
  const categories: Record<string, number> = {};
  const statuses: Record<string, number> = {};
  for (const entry of entries) {
    categories[entry.category] = (categories[entry.category] ?? 0) + 1;
    statuses[entry.status] = (statuses[entry.status] ?? 0) + 1;
  }
  return {
    total: entries.length,
    ids: entries.map((entry) => entry.id),
    categories,
    statuses,
  };
}

export function findUnknownPublishIds(
  entries: ParsedKnowledgeEntry[],
  publishIds: string[],
): string[] {
  const known = new Set(entries.map((entry) => entry.id));
  return publishIds.filter((id) => !known.has(id));
}

export function isProductionDatabase(database: string): boolean {
  return [
    "portfolio-chat-db",
    "portfolio-chat-db-production",
    "portfolio-chat-db-prod",
  ].includes(database);
}

function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function sqlValue(value: string | null | undefined): string {
  return value === null || value === undefined ? "NULL" : sqlString(value);
}

export function buildMergeStatements(
  entries: ParsedKnowledgeEntry[],
  publishIds: string[] = [],
): string[] {
  const publishSet = new Set(publishIds);
  const statements: string[] = [];

  for (const entry of entries) {
    const status =
      entry.status === "published" || publishSet.has(entry.id)
        ? "published"
        : "draft";
    statements.push(
      `INSERT INTO entries (id, category, level, status, valid_until, reference_url, created_at, updated_at, deleted_at) VALUES (${[
        entry.id,
        entry.category,
        entry.level,
        status,
        entry.validUntil ?? null,
        null,
        entry.updatedAt,
        entry.updatedAt,
        null,
      ]
        .map(sqlValue)
        .join(
          ", ",
        )}) ON CONFLICT(id) DO UPDATE SET category=excluded.category, level=excluded.level, status=excluded.status, valid_until=excluded.valid_until, updated_at=excluded.updated_at, deleted_at=NULL;`,
    );
    statements.push(
      `DELETE FROM entry_i18n WHERE entry_id=${sqlString(entry.id)};`,
    );
    statements.push(
      `DELETE FROM entry_aliases WHERE entry_id=${sqlString(entry.id)};`,
    );
    statements.push(
      `DELETE FROM entry_tags WHERE entry_id=${sqlString(entry.id)};`,
    );
    statements.push(
      `INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (${[
        entry.id,
        "es",
        entry.question.es,
        entry.answer.es,
      ]
        .map(sqlString)
        .join(", ")});`,
    );
    if (entry.question.en && entry.answer.en) {
      statements.push(
        `INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (${[
          entry.id,
          "en",
          entry.question.en,
          entry.answer.en,
        ]
          .map(sqlString)
          .join(", ")});`,
      );
    }
    for (const alias of entry.aliases) {
      statements.push(
        `INSERT OR IGNORE INTO entry_aliases (entry_id, alias) VALUES (${sqlString(entry.id)}, ${sqlString(alias)});`,
      );
    }
    for (const tag of entry.tags) {
      statements.push(
        `INSERT OR IGNORE INTO entry_tags (entry_id, tag) VALUES (${sqlString(entry.id)}, ${sqlString(tag)});`,
      );
    }
  }

  statements.push(
    "UPDATE meta SET kb_version = kb_version + 1, updated_at = datetime('now') WHERE id = 1;",
  );
  return statements;
}
