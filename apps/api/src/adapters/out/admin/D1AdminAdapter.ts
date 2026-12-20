import type {
  ProfileInfo,
  SuggestedChip,
} from "../../../domain/model/KnowledgeEntry";
import type {
  AdminDataPort,
  AdminPendingQuestion,
} from "../../../application/ports/AdminPorts";

export class D1AdminAdapter implements AdminDataPort {
  constructor(private readonly db: D1Database) {}

  async listEntries() {
    return this.db
      .prepare(
        "SELECT e.id, e.category, e.level, e.status, e.valid_until AS validUntil, e.reference_url AS referenceUrl, e.updated_at AS updatedAt, i.lang, i.question, i.answer FROM entries e JOIN entry_i18n i ON i.entry_id = e.id WHERE e.deleted_at IS NULL ORDER BY e.updated_at DESC, e.id",
      )
      .all<Record<string, unknown>>();
  }

  async getEntry(id: string): Promise<Record<string, unknown> | null> {
    const rows = await this.db
      .prepare(
        "SELECT e.id, e.category, e.level, e.status, e.valid_until AS validUntil, e.reference_url AS referenceUrl, e.updated_at AS updatedAt, i.lang, i.question, i.answer FROM entries e JOIN entry_i18n i ON i.entry_id = e.id WHERE e.id = ? AND e.deleted_at IS NULL ORDER BY i.lang",
      )
      .bind(id)
      .all<Record<string, unknown>>();
    return rows.results.length ? { id, translations: rows.results } : null;
  }

  async softDelete(id: string, now: string): Promise<boolean> {
    const result = await this.db.batch([
      this.db
        .prepare(
          "UPDATE entries SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
        )
        .bind(now, now, id),
      this.db
        .prepare(
          "UPDATE meta SET kb_version = kb_version + 1, updated_at = ? WHERE id = 1 AND changes() > 0",
        )
        .bind(now),
      this.db
        .prepare(
          "INSERT INTO admin_audit (id, action, target_type, target_id, created_at) SELECT ?, 'entry.delete', 'entry', id, ? FROM entries WHERE id = ? AND deleted_at = ?",
        )
        .bind(crypto.randomUUID(), now, id, now),
    ]);
    return (result[0]?.meta.changes ?? 0) > 0;
  }

  status() {
    return this.db
      .prepare(
        "SELECT status, COUNT(*) AS count FROM pending_questions GROUP BY status",
      )
      .all<{ status: string; count: number }>();
  }

  async updateProfile(profile: ProfileInfo, now: string): Promise<void> {
    await this.db.batch([
      this.db
        .prepare(
          "UPDATE profile SET full_name = ?, role = ?, location = ?, work_mode = ?, availability_label_es = ?, availability_label_en = ?, availability_valid_until = ?, availability_fallback_es = ?, availability_fallback_en = ?, github_url = ?, linkedin_url = ?, cv_url = ?, repository_url = ?, updated_at = ? WHERE id = 1",
        )
        .bind(
          profile.fullName,
          profile.role,
          profile.location,
          profile.workMode,
          profile.availability.labelEs,
          profile.availability.labelEn,
          profile.availability.validUntil,
          profile.availability.fallbackEs,
          profile.availability.fallbackEn,
          profile.links.github,
          profile.links.linkedin,
          profile.links.cv,
          profile.links.repository,
          now,
        ),
      this.db
        .prepare(
          "UPDATE meta SET kb_version = kb_version + 1, updated_at = ? WHERE id = 1",
        )
        .bind(now),
      this.db
        .prepare(
          "INSERT INTO admin_audit (id, action, target_type, created_at) VALUES (?, 'profile.update', 'profile', ?)",
        )
        .bind(crypto.randomUUID(), now),
    ]);
  }

  async updateChips(chips: SuggestedChip[], now: string): Promise<void> {
    await this.db.batch([
      this.db.prepare("DELETE FROM chips"),
      ...chips.map((chip, position) =>
        this.db
          .prepare(
            "INSERT INTO chips (entry_id, position, label_es, label_en) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM entries WHERE id = ? AND status = 'published' AND deleted_at IS NULL)",
          )
          .bind(
            chip.entryId,
            position,
            chip.label.es,
            chip.label.en,
            chip.entryId,
          ),
      ),
      this.db
        .prepare(
          "UPDATE meta SET kb_version = kb_version + 1, updated_at = ? WHERE id = 1",
        )
        .bind(now),
      this.db
        .prepare(
          "INSERT INTO admin_audit (id, action, target_type, created_at) VALUES (?, 'chips.update', 'chips', ?)",
        )
        .bind(crypto.randomUUID(), now),
    ]);
  }

  async metrics(): Promise<Record<string, unknown>> {
    const [statuses, cache, total, noAnswer, top] = await Promise.all([
      this.db
        .prepare(
          "SELECT status, COUNT(*) AS count FROM chat_events GROUP BY status",
        )
        .all<{ status: string; count: number }>(),
      this.db
        .prepare(
          "SELECT COALESCE(AVG(cache_hit), 0) AS hit_rate FROM chat_events",
        )
        .first<{ hit_rate: number }>(),
      this.db
        .prepare("SELECT COUNT(*) AS count FROM chat_events")
        .first<{ count: number }>(),
      this.db
        .prepare(
          "SELECT COUNT(*) AS count FROM chat_events WHERE status = 'no_answer'",
        )
        .first<{ count: number }>(),
      this.db
        .prepare(
          "SELECT id, text_sanitized, occurrences, last_seen FROM pending_questions WHERE status = 'open' ORDER BY occurrences DESC LIMIT 10",
        )
        .all(),
    ]);
    return {
      countsByStatus: statuses.results,
      cacheHitRate: cache?.hit_rate ?? 0,
      totalEvents: total?.count ?? 0,
      noAnswerRate: total?.count ? (noAnswer?.count ?? 0) / total.count : 0,
      topPending: top.results,
    };
  }

  async exportContent(): Promise<Record<string, unknown>> {
    const [profile, entries, chips] = await Promise.all([
      this.db.prepare("SELECT * FROM profile WHERE id = 1").first(),
      this.listEntries(),
      this.db
        .prepare(
          "SELECT entry_id AS entryId, label_es AS labelEs, label_en AS labelEn, position FROM chips ORDER BY position",
        )
        .all(),
    ]);
    return { profile, entries: entries.results, chips: chips.results };
  }

  pending(status: "open" | "answered" | "dismissed", limit: number) {
    return this.db
      .prepare(
        "SELECT id, text_sanitized, language, reason, occurrences, first_seen, last_seen FROM pending_questions WHERE status = ? ORDER BY occurrences DESC, last_seen DESC LIMIT ?",
      )
      .bind(status, limit)
      .all<AdminPendingQuestion>();
  }

  async dismiss(id: string, now: string): Promise<boolean> {
    const result = await this.db.batch([
      this.db
        .prepare(
          "UPDATE pending_questions SET status = 'dismissed' WHERE id = ? AND status = 'open'",
        )
        .bind(id),
      this.db
        .prepare(
          "INSERT INTO admin_audit (id, action, target_type, target_id, created_at) SELECT ?, 'pending.dismiss', 'pending_question', id, ? FROM pending_questions WHERE id = ? AND status = 'dismissed'",
        )
        .bind(crypto.randomUUID(), now, id),
    ]);
    return (result[0]?.meta.changes ?? 0) > 0;
  }

  async answerPending(
    id: string,
    entry: import("../../../application/ports/AdminPorts").AdminEntryDraft,
    now: string,
  ): Promise<string | null> {
    const row = await this.db
      .prepare(
        "SELECT id FROM pending_questions WHERE id = ? AND status = 'open'",
      )
      .bind(id)
      .first<{ id: string }>();
    if (!row) return null;
    const entryId = `pending-${id.toLowerCase().replace(/[^a-z0-9-]/g, "-")}`;
    const statements = [
      this.db
        .prepare(
          "INSERT INTO entries (id, category, level, status, valid_until, reference_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          entryId,
          entry.category,
          entry.level,
          entry.publish ? "published" : "draft",
          entry.validUntil ?? null,
          entry.referenceUrl ?? null,
          now,
          now,
        ),
      this.db
        .prepare(
          "INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (?, 'es', ?, ?)",
        )
        .bind(entryId, entry.es.question, entry.es.answer),
      ...(entry.en
        ? [
            this.db
              .prepare(
                "INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (?, 'en', ?, ?)",
              )
              .bind(entryId, entry.en.question, entry.en.answer),
          ]
        : []),
      ...entry.aliases.map((alias) =>
        this.db
          .prepare("INSERT INTO entry_aliases (entry_id, alias) VALUES (?, ?)")
          .bind(entryId, alias),
      ),
      ...entry.tags.map((tag) =>
        this.db
          .prepare("INSERT INTO entry_tags (entry_id, tag) VALUES (?, ?)")
          .bind(entryId, tag),
      ),
      this.db
        .prepare(
          "UPDATE pending_questions SET status = 'answered', resolved_entry_id = ? WHERE id = ? AND status = 'open'",
        )
        .bind(entryId, id),
      this.db
        .prepare(
          "UPDATE meta SET kb_version = kb_version + 1, updated_at = ? WHERE id = 1",
        )
        .bind(now),
      this.db
        .prepare(
          "INSERT INTO admin_audit (id, action, target_type, target_id, created_at) VALUES (?, 'pending.answer', 'entry', ?, ?)",
        )
        .bind(crypto.randomUUID(), entryId, now),
    ];
    await this.db.batch(statements);
    return entryId;
  }

  async createEntry(
    entry: import("../../../application/ports/AdminPorts").AdminEntryDraft,
    now: string,
  ): Promise<string> {
    const id = `entry-${crypto.randomUUID()}`;
    const statements = [
      this.db
        .prepare(
          "INSERT INTO entries (id, category, level, status, valid_until, reference_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          id,
          entry.category,
          entry.level,
          entry.publish ? "published" : "draft",
          entry.validUntil ?? null,
          entry.referenceUrl ?? null,
          now,
          now,
        ),
      this.db
        .prepare(
          "INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (?, 'es', ?, ?)",
        )
        .bind(id, entry.es.question, entry.es.answer),
      ...(entry.en
        ? [
            this.db
              .prepare(
                "INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (?, 'en', ?, ?)",
              )
              .bind(id, entry.en.question, entry.en.answer),
          ]
        : []),
      ...entry.aliases.map((alias) =>
        this.db
          .prepare("INSERT INTO entry_aliases (entry_id, alias) VALUES (?, ?)")
          .bind(id, alias),
      ),
      ...entry.tags.map((tag) =>
        this.db
          .prepare("INSERT INTO entry_tags (entry_id, tag) VALUES (?, ?)")
          .bind(id, tag),
      ),
      this.db
        .prepare(
          "UPDATE meta SET kb_version = kb_version + 1, updated_at = ? WHERE id = 1",
        )
        .bind(now),
      this.db
        .prepare(
          "INSERT INTO admin_audit (id, action, target_type, target_id, created_at) VALUES (?, 'entry.create', 'entry', ?, ?)",
        )
        .bind(crypto.randomUUID(), id, now),
    ];
    await this.db.batch(statements);
    return id;
  }

  async updateEntry(
    id: string,
    entry: import("../../../application/ports/AdminPorts").AdminEntryDraft,
    now: string,
  ): Promise<boolean> {
    const exists = await this.db
      .prepare("SELECT id FROM entries WHERE id = ? AND deleted_at IS NULL")
      .bind(id)
      .first<{ id: string }>();
    if (!exists) return false;
    const statements = [
      this.db
        .prepare(
          "UPDATE entries SET category = ?, level = ?, status = ?, valid_until = ?, reference_url = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
        )
        .bind(
          entry.category,
          entry.level,
          entry.publish ? "published" : "draft",
          entry.validUntil ?? null,
          entry.referenceUrl ?? null,
          now,
          id,
        ),
      this.db.prepare("DELETE FROM entry_i18n WHERE entry_id = ?").bind(id),
      this.db
        .prepare(
          "INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (?, 'es', ?, ?)",
        )
        .bind(id, entry.es.question, entry.es.answer),
      ...(entry.en
        ? [
            this.db
              .prepare(
                "INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (?, 'en', ?, ?)",
              )
              .bind(id, entry.en.question, entry.en.answer),
          ]
        : []),
      this.db.prepare("DELETE FROM entry_aliases WHERE entry_id = ?").bind(id),
      ...entry.aliases.map((alias) =>
        this.db
          .prepare("INSERT INTO entry_aliases (entry_id, alias) VALUES (?, ?)")
          .bind(id, alias),
      ),
      this.db.prepare("DELETE FROM entry_tags WHERE entry_id = ?").bind(id),
      ...entry.tags.map((tag) =>
        this.db
          .prepare("INSERT INTO entry_tags (entry_id, tag) VALUES (?, ?)")
          .bind(id, tag),
      ),
      this.db
        .prepare(
          "UPDATE meta SET kb_version = kb_version + 1, updated_at = ? WHERE id = 1",
        )
        .bind(now),
      this.db
        .prepare(
          "INSERT INTO admin_audit (id, action, target_type, target_id, created_at) VALUES (?, 'entry.update', 'entry', ?, ?)",
        )
        .bind(crypto.randomUUID(), id, now),
    ];
    await this.db.batch(statements);
    return true;
  }
}
