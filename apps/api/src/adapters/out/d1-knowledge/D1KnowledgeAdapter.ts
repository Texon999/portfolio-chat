import type { KnowledgePort } from "../../../application/ports/KnowledgePort";
import type {
  KnowledgeCategory,
  KnowledgeEntry,
  KnowledgeLevel,
  ProfileInfo,
  SuggestedChip,
  UnworkedTopics,
} from "../../../domain/model/KnowledgeEntry";

interface EntryRow {
  id: string;
  category: KnowledgeCategory;
  level: KnowledgeLevel;
  valid_until: string | null;
  reference_url: string | null;
  updated_at: string;
}

interface I18nRow {
  entry_id: string;
  lang: "es" | "en";
  question: string;
  answer: string;
}

interface ValueRow {
  entry_id: string;
  value: string;
}

export class D1KnowledgeAdapter implements KnowledgePort {
  constructor(private readonly db: D1Database) {}

  async getProfile(): Promise<ProfileInfo> {
    const row = await this.db
      .prepare("SELECT * FROM profile WHERE id = 1")
      .first<{
        full_name: string;
        role: string;
        location: string;
        work_mode: string;
        availability_label_es: string;
        availability_label_en: string;
        availability_valid_until: string;
        availability_fallback_es: string;
        availability_fallback_en: string;
        github_url: string;
        linkedin_url: string;
        cv_url: string;
        repository_url: string;
        updated_at: string;
      }>();
    if (!row)
      throw new Error("The D1 profile singleton has not been initialized.");

    return {
      fullName: row.full_name,
      role: row.role,
      location: row.location,
      workMode: row.work_mode,
      availability: {
        labelEs: row.availability_label_es,
        labelEn: row.availability_label_en,
        validUntil: row.availability_valid_until,
        fallbackEs: row.availability_fallback_es,
        fallbackEn: row.availability_fallback_en,
      },
      links: {
        github: row.github_url,
        linkedin: row.linkedin_url,
        cv: row.cv_url,
        repository: row.repository_url,
      },
      updatedAt: row.updated_at,
    };
  }

  async getKbVersion(): Promise<number> {
    const row = await this.db
      .prepare("SELECT kb_version FROM meta WHERE id = 1")
      .first<{ kb_version: number }>();
    if (!row) throw new Error("The D1 knowledge version is missing.");
    return row.kb_version;
  }

  async getAllEntries(): Promise<KnowledgeEntry[]> {
    const rows = await this.db
      .prepare(
        "SELECT id, category, level, valid_until, reference_url, updated_at FROM entries WHERE status = 'published' AND deleted_at IS NULL ORDER BY id",
      )
      .all<EntryRow>();
    return this.hydrateEntries(rows.results);
  }

  async getEntryById(id: string): Promise<KnowledgeEntry | null> {
    const row = await this.db
      .prepare(
        "SELECT id, category, level, valid_until, reference_url, updated_at FROM entries WHERE id = ? AND status = 'published' AND deleted_at IS NULL",
      )
      .bind(id)
      .first<EntryRow>();
    if (!row) return null;
    return (await this.hydrateEntries([row]))[0] ?? null;
  }

  async getChips(): Promise<SuggestedChip[]> {
    const result = await this.db
      .prepare(
        "SELECT c.entry_id, c.label_es, c.label_en FROM chips c JOIN entries e ON e.id = c.entry_id WHERE e.status = 'published' AND e.deleted_at IS NULL ORDER BY c.position",
      )
      .all<{ entry_id: string; label_es: string; label_en: string }>();
    return result.results.map((row) => ({
      entryId: row.entry_id,
      label: { es: row.label_es, en: row.label_en },
    }));
  }

  async getUnworkedTopics(): Promise<UnworkedTopics> {
    const result = await this.db
      .prepare("SELECT topic, updated_at FROM unworked_topics ORDER BY topic")
      .all<{ topic: string; updated_at: string }>();
    return {
      updatedAt: result.results.reduce(
        (latest, row) => (row.updated_at > latest ? row.updated_at : latest),
        "1970-01-01",
      ),
      topics: result.results.map((row) => row.topic),
    };
  }

  private async hydrateEntries(rows: EntryRow[]): Promise<KnowledgeEntry[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const placeholders = ids.map(() => "?").join(", ");
    const [translations, aliases, tags] = await Promise.all([
      this.db
        .prepare(
          `SELECT entry_id, lang, question, answer FROM entry_i18n WHERE entry_id IN (${placeholders})`,
        )
        .bind(...ids)
        .all<I18nRow>(),
      this.db
        .prepare(
          `SELECT entry_id, alias AS value FROM entry_aliases WHERE entry_id IN (${placeholders})`,
        )
        .bind(...ids)
        .all<ValueRow>(),
      this.db
        .prepare(
          `SELECT entry_id, tag AS value FROM entry_tags WHERE entry_id IN (${placeholders})`,
        )
        .bind(...ids)
        .all<ValueRow>(),
    ]);

    const translationsById = groupByEntry(translations.results);
    const aliasesById = groupByEntry(aliases.results);
    const tagsById = groupByEntry(tags.results);

    return rows.map((row) => {
      const localized = translationsById.get(row.id) ?? [];
      const es = localized.find((translation) => translation.lang === "es");
      if (!es)
        throw new Error(
          `Published entry ${row.id} is missing its required Spanish translation.`,
        );
      const en = localized.find((translation) => translation.lang === "en");
      return {
        id: row.id,
        category: row.category,
        level: row.level,
        updatedAt: row.updated_at,
        validUntil: row.valid_until ?? undefined,
        referenceUrl: row.reference_url ?? undefined,
        tags: tagsById.get(row.id)?.map((item) => item.value) ?? [],
        aliases: aliasesById.get(row.id)?.map((item) => item.value) ?? [],
        question: { es: es.question, en: en?.question },
        answer: { es: es.answer, en: en?.answer },
      };
    });
  }
}

function groupByEntry<T extends { entry_id: string }>(
  rows: T[],
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const values = grouped.get(row.entry_id) ?? [];
    values.push(row);
    grouped.set(row.entry_id, values);
  }
  return grouped;
}
