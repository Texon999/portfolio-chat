import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  ChipsArraySchema,
  EntriesArraySchema,
  ProfileInfoSchema,
  UnworkedTopicsSchema,
} from "../src/adapters/out/json-knowledge/knowledgeSchemas";

const root = fileURLToPath(new URL("..", import.meta.url));
const BundleSchema = z.object({
  profile: ProfileInfoSchema,
  entries: EntriesArraySchema,
  chips: ChipsArraySchema,
  unworkedTopics: UnworkedTopicsSchema,
});

interface Options {
  database: string;
  remote: boolean;
  publish: boolean;
  preserveStatus: boolean;
  input?: string;
  output?: string;
  config?: string;
  env?: string;
}

function optionsFrom(args: string[]): Options {
  const options: Options = {
    database: "portfolio-chat-db",
    remote: false,
    publish: false,
    preserveStatus: false,
  };
  for (let index = 0; index < args.length; index++) {
    const value = args[index];
    if (value === "--remote") options.remote = true;
    else if (value === "--publish") options.publish = true;
    else if (value === "--preserve-status") options.preserveStatus = true;
    else if (value === "--database")
      options.database = requiredValue(args, ++index, value);
    else if (value === "--input")
      options.input = requiredValue(args, ++index, value);
    else if (value === "--output")
      options.output = requiredValue(args, ++index, value);
    else if (value === "--config")
      options.config = requiredValue(args, ++index, value);
    else if (value === "--env")
      options.env = requiredValue(args, ++index, value);
    else throw new Error(`Unknown option: ${value}`);
  }
  return options;
}

function requiredValue(args: string[], index: number, flag: string): string {
  const value = args[index];
  if (!value || value.startsWith("--"))
    throw new Error(`${flag} requires a value.`);
  return value;
}

function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function runWrangler(
  options: Options,
  sql: string,
  mode: "file" | "command" = "file",
): string {
  const tempDir = mkdtempSync(join(tmpdir(), "portfolio-chat-kb-"));
  const sqlPath = join(tempDir, "query.sql");
  try {
    const args = [
      "d1",
      "execute",
      options.database,
      "--config",
      options.config ? resolve(options.config) : join(root, "wrangler.toml"),
      ...(options.env ? ["--env", options.env] : []),
      options.remote ? "--remote" : "--local",
      "--json",
    ];
    if (mode === "file") {
      writeFileSync(sqlPath, sql, "utf8");
      args.push("--file", sqlPath);
    } else {
      args.push("--command", sql);
    }
    return execFileSync(
      process.execPath,
      [resolve(root, "../../node_modules/wrangler/bin/wrangler.js"), ...args],
      {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function decodeResults<T>(text: string): T[][] {
  const jsonStart = text.search(/^\[/m);
  if (jsonStart < 0) throw new Error("D1 did not return JSON output.");
  const parsed = JSON.parse(text.slice(jsonStart)) as Array<{
    success: boolean;
    results?: T[];
    error?: string;
  }>;
  const failed = parsed.find((result) => !result.success);
  if (failed) throw new Error(failed.error ?? "D1 query failed.");
  return parsed.map((result) => result.results ?? []);
}

function importBundle(options: Options): void {
  const input = resolve(options.input ?? "seeds/development/knowledge.json");
  const bundle = BundleSchema.parse(JSON.parse(readFileSync(input, "utf8")));
  const statements: string[] = [
    "DELETE FROM profile;",
    "DELETE FROM entries;",
    "DELETE FROM unworked_topics;",
  ];
  const p = bundle.profile;
  statements.push(
    `INSERT INTO profile (id, full_name, role, location, work_mode, availability_label_es, availability_label_en, availability_valid_until, availability_fallback_es, availability_fallback_en, github_url, linkedin_url, cv_url, repository_url, updated_at) VALUES (1, ${[p.fullName, p.role, p.location, p.workMode, p.availability.labelEs, p.availability.labelEn, p.availability.validUntil, p.availability.fallbackEs, p.availability.fallbackEn, p.links.github, p.links.linkedin, p.links.cv, p.links.repository, p.updatedAt].map(sqlString).join(", ")}) ON CONFLICT(id) DO UPDATE SET full_name=excluded.full_name, role=excluded.role, location=excluded.location, work_mode=excluded.work_mode, availability_label_es=excluded.availability_label_es, availability_label_en=excluded.availability_label_en, availability_valid_until=excluded.availability_valid_until, availability_fallback_es=excluded.availability_fallback_es, availability_fallback_en=excluded.availability_fallback_en, github_url=excluded.github_url, linkedin_url=excluded.linkedin_url, cv_url=excluded.cv_url, repository_url=excluded.repository_url, updated_at=excluded.updated_at;`,
  );

  for (const entry of bundle.entries) {
    const status = options.publish
      ? "published"
      : options.preserveStatus
        ? (entry.status ?? "draft")
        : "draft";
    statements.push(
      `INSERT INTO entries (id, category, level, status, valid_until, reference_url, created_at, updated_at, deleted_at) VALUES (${[entry.id, entry.category, entry.level, status, entry.validUntil ?? null, entry.referenceUrl ?? null, entry.updatedAt, entry.updatedAt, null].map(sqlValue).join(", ")}) ON CONFLICT(id) DO UPDATE SET category=excluded.category, level=excluded.level, status=excluded.status, valid_until=excluded.valid_until, reference_url=excluded.reference_url, updated_at=excluded.updated_at, deleted_at=NULL;`,
    );
    statements.push(
      `DELETE FROM entry_i18n WHERE entry_id=${sqlString(entry.id)};`,
    );
    for (const lang of ["es", "en"] as const) {
      const question = entry.question[lang];
      const answer = entry.answer[lang];
      if (question && answer)
        statements.push(
          `INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (${[entry.id, lang, question, answer].map(sqlString).join(", ")});`,
        );
    }
    statements.push(
      `DELETE FROM entry_aliases WHERE entry_id=${sqlString(entry.id)};`,
    );
    for (const alias of entry.aliases)
      statements.push(
        `INSERT INTO entry_aliases (entry_id, alias) VALUES (${sqlString(entry.id)}, ${sqlString(alias)});`,
      );
    statements.push(
      `DELETE FROM entry_tags WHERE entry_id=${sqlString(entry.id)};`,
    );
    for (const tag of entry.tags)
      statements.push(
        `INSERT INTO entry_tags (entry_id, tag) VALUES (${sqlString(entry.id)}, ${sqlString(tag)});`,
      );
  }

  statements.push("DELETE FROM chips;");
  bundle.chips.forEach((chip, position) => {
    statements.push(
      `INSERT INTO chips (entry_id, position, label_es, label_en) VALUES (${[sqlString(chip.entryId), String(position), sqlString(chip.label.es), sqlString(chip.label.en)].join(", ")});`,
    );
  });
  statements.push("DELETE FROM unworked_topics;");
  for (const topic of bundle.unworkedTopics.topics) {
    statements.push(
      `INSERT INTO unworked_topics (topic, updated_at) VALUES (${sqlString(topic)}, ${sqlString(bundle.unworkedTopics.updatedAt)});`,
    );
  }
  statements.push(
    "UPDATE meta SET kb_version=kb_version+1, updated_at=datetime('now') WHERE id=1;",
  );
  runWrangler(options, `${statements.join("\n")}\n`);
}

function sqlValue(value: string | null): string {
  return value === null ? "NULL" : sqlString(value);
}

function exportBundle(options: Options): void {
  const queries = [
    "SELECT * FROM profile WHERE id=1",
    "SELECT * FROM entries ORDER BY id",
    "SELECT * FROM entry_i18n ORDER BY entry_id, lang",
    "SELECT entry_id, alias AS value FROM entry_aliases ORDER BY entry_id, alias",
    "SELECT entry_id, tag AS value FROM entry_tags ORDER BY entry_id, tag",
    "SELECT entry_id, position, label_es, label_en FROM chips ORDER BY position",
    "SELECT topic, updated_at FROM unworked_topics ORDER BY topic",
  ];
  const results = decodeResults<Record<string, unknown>>(
    runWrangler(options, `${queries.join(";\n")}\n`, "command"),
  );
  const [
    profileRows = [],
    entryRows = [],
    i18nRows = [],
    aliasRows = [],
    tagRows = [],
    chipRows = [],
    topicRows = [],
  ] = results;
  const rawProfile = profileRows[0];
  if (!rawProfile) throw new Error("D1 profile singleton is empty.");
  const translations = new Map<
    string,
    Record<string, { question: string; answer: string }>
  >();
  for (const row of i18nRows) {
    const byLang = translations.get(String(row.entry_id)) ?? {};
    byLang[String(row.lang)] = {
      question: String(row.question),
      answer: String(row.answer),
    };
    translations.set(String(row.entry_id), byLang);
  }
  const grouped = (rows: Record<string, unknown>[]) => {
    const values = new Map<string, string[]>();
    for (const row of rows)
      values.set(String(row.entry_id), [
        ...(values.get(String(row.entry_id)) ?? []),
        String(row.value),
      ]);
    return values;
  };
  const aliases = grouped(aliasRows);
  const tags = grouped(tagRows);
  const exportedEntries = entryRows.map((row) => {
    const localized = translations.get(String(row.id)) ?? {};
    const es = localized.es;
    if (!es)
      throw new Error(`Entry ${String(row.id)} has no Spanish translation.`);
    return {
      id: row.id,
      category: row.category,
      level: row.level,
      status: row.status,
      updatedAt: row.updated_at,
      ...(row.valid_until ? { validUntil: row.valid_until } : {}),
      ...(row.reference_url ? { referenceUrl: row.reference_url } : {}),
      question: {
        es: es.question,
        ...(localized.en ? { en: localized.en.question } : {}),
      },
      answer: {
        es: es.answer,
        ...(localized.en ? { en: localized.en.answer } : {}),
      },
      aliases: aliases.get(String(row.id)) ?? [],
      tags: tags.get(String(row.id)) ?? [],
    };
  });
  const output = {
    profile: {
      fullName: rawProfile.full_name,
      role: rawProfile.role,
      location: rawProfile.location,
      workMode: rawProfile.work_mode,
      availability: {
        labelEs: rawProfile.availability_label_es,
        labelEn: rawProfile.availability_label_en,
        validUntil: rawProfile.availability_valid_until,
        fallbackEs: rawProfile.availability_fallback_es,
        fallbackEn: rawProfile.availability_fallback_en,
      },
      links: {
        github: rawProfile.github_url,
        linkedin: rawProfile.linkedin_url,
        cv: rawProfile.cv_url,
        repository: rawProfile.repository_url,
      },
      updatedAt: rawProfile.updated_at,
    },
    entries: exportedEntries,
    chips: chipRows.map((row) => ({
      entryId: row.entry_id,
      label: { es: row.label_es, en: row.label_en },
    })),
    unworkedTopics: {
      updatedAt: topicRows[0]?.updated_at ?? "1970-01-01",
      topics: topicRows.map((row) => row.topic),
    },
  };
  BundleSchema.parse(output);
  const target = resolve(options.output ?? "kb-export.json");
  writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`, "utf8");
}

const operation = process.argv[2];
const options = optionsFrom(process.argv.slice(3));
if (operation === "import") importBundle(options);
else if (operation === "export") exportBundle(options);
else throw new Error("Use kb.ts import or kb.ts export.");
