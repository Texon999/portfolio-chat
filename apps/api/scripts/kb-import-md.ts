import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildMergeStatements,
  findUnknownPublishIds,
  isProductionDatabase,
  parsePortfolioMarkdown,
  summarizeEntries,
  type KbIssue,
  type KbWarning,
} from "./kb-md";

const root = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = resolve(root, "../..");
const tsxCli = resolve(root, "../../node_modules/tsx/dist/cli.mjs");
const wranglerCli = resolve(
  root,
  "../../node_modules/wrangler/bin/wrangler.js",
);

interface Options {
  input: string;
  dryRun: boolean;
  remote: boolean;
  local: boolean;
  database?: string;
  config?: string;
  env?: string;
  publishIds: string[];
  backupDir: string;
  yesProduction: boolean;
}

function requiredValue(args: string[], index: number, flag: string): string {
  const value = args[index];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requiere un valor.`);
  }
  return value;
}

function parseOptions(args: string[]): Options {
  const options: Options = {
    input: join(repoRoot, "contenido/portafolio.md"),
    dryRun: false,
    remote: false,
    local: false,
    publishIds: [],
    backupDir: join(homedir(), "portfolio-chat-backups"),
    yesProduction: false,
  };

  for (let index = 0; index < args.length; index++) {
    const value = args[index];
    if (value === "--dry-run") options.dryRun = true;
    else if (value === "--remote") options.remote = true;
    else if (value === "--local") options.local = true;
    else if (value === "--yes-production") options.yesProduction = true;
    else if (value === "--input") {
      options.input = resolve(
        process.cwd(),
        requiredValue(args, ++index, value),
      );
    } else if (value === "--database") {
      options.database = requiredValue(args, ++index, value);
    } else if (value === "--config") {
      options.config = resolve(
        process.cwd(),
        requiredValue(args, ++index, value),
      );
    } else if (value === "--env") {
      options.env = requiredValue(args, ++index, value);
    } else if (value === "--backup-dir") {
      options.backupDir = resolve(
        process.cwd(),
        requiredValue(args, ++index, value),
      );
    } else if (value === "--publish") {
      const ids = requiredValue(args, ++index, value)
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
      if (ids.length === 0)
        throw new Error("--publish requiere al menos un id.");
      options.publishIds.push(...ids);
    } else {
      throw new Error(`Opción desconocida: ${value}`);
    }
  }

  if (options.remote && options.local) {
    throw new Error("Usa solo uno: --remote o --local.");
  }
  return options;
}

function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  if (rel === "") return true;
  const comparable = process.platform === "win32" ? rel.toLowerCase() : rel;
  return !comparable.startsWith("..") && !isAbsolute(rel);
}

function formatIssue(issue: KbIssue): string {
  const entry = issue.entryIndex
    ? `Ficha ${issue.entryIndex}${issue.entryId ? ` (${issue.entryId})` : ""}, `
    : "";
  return `${entry}línea ${issue.line}: ${issue.message}`;
}

function formatWarning(warning: KbWarning): string {
  const entry = warning.entryIndex
    ? `Ficha ${warning.entryIndex}${warning.entryId ? ` (${warning.entryId})` : ""}, `
    : "";
  return `${entry}línea ${warning.line}: ${warning.message}`;
}

function printSummary(
  summary: ReturnType<typeof summarizeEntries>,
  warnings: KbWarning[],
  entriesWithPublishedStatus: number,
): void {
  console.log(`Fichas: ${summary.total}`);
  console.log(`IDs: ${summary.ids.join(", ")}`);
  console.log(
    `Categorías: ${
      Object.entries(summary.categories)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([category, count]) => `${category}: ${count}`)
        .join(", ") || "ninguna"
    }`,
  );
  console.log(
    `Estados: ${
      Object.entries(summary.statuses)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([status, count]) => `${status}: ${count}`)
        .join(", ") || "ninguno"
    }`,
  );
  if (entriesWithPublishedStatus > 0) {
    console.log(
      `Atención: ${entriesWithPublishedStatus} ficha(s) tienen estado: published y se publicarán al importar.`,
    );
  }
  if (warnings.length === 0) {
    console.log("Advertencias: ninguna.");
    return;
  }
  console.log("Advertencias:");
  for (const warning of warnings) console.log(`- ${formatWarning(warning)}`);
}

function runKbExport(options: Options, backupPath: string): void {
  const args = [
    "scripts/kb.ts",
    "export",
    "--output",
    backupPath,
    "--database",
    options.database as string,
    options.remote ? "--remote" : "--local",
  ];
  if (options.config) args.push("--config", options.config);
  if (options.env) args.push("--env", options.env);
  execFileSync(process.execPath, [tsxCli, ...args], {
    cwd: root,
    stdio: "inherit",
  });
}

function runWrangler(options: Options, sql: string): void {
  const tempDir = mkdtempSync(join(tmpdir(), "portfolio-chat-md-"));
  const sqlPath = join(tempDir, "import.sql");
  const config =
    options.config ??
    (options.remote ? undefined : join(root, "wrangler.toml"));
  if (!config) throw new Error("Falta --config para la base remota.");
  try {
    writeFileSync(sqlPath, `${sql}\n`, "utf8");
    const args = [
      "d1",
      "execute",
      options.database as string,
      "--config",
      config,
      ...(options.env ? ["--env", options.env] : []),
      options.remote ? "--remote" : "--local",
      "--file",
      sqlPath,
    ];
    execFileSync(process.execPath, [wranglerCli, ...args], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    });
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function main(): void {
  const options = parseOptions(process.argv.slice(2));
  if (!existsSync(options.input)) {
    throw new Error(`No existe el archivo de contenido: ${options.input}`);
  }

  const parsed = parsePortfolioMarkdown(readFileSync(options.input, "utf8"));
  if (parsed.errors.length > 0) {
    for (const issue of parsed.errors) console.error(formatIssue(issue));
    console.error(
      `\n${parsed.errors.length} error(es) de validación. No se escribió nada.`,
    );
    process.exitCode = 1;
    return;
  }

  const summary = summarizeEntries(parsed.entries);
  const entriesWithPublishedStatus = parsed.entries.filter(
    (entry) => entry.status === "published",
  ).length;
  printSummary(summary, parsed.warnings, entriesWithPublishedStatus);

  if (options.dryRun) {
    console.log("\nDry run: no se escribió nada en D1.");
    return;
  }

  if (!options.remote && !options.local) {
    throw new Error("Indica la base con --remote o --local.");
  }
  if (!options.database) {
    throw new Error("Indica la base explícitamente con --database <nombre>.");
  }

  if (options.remote) {
    if (!options.config) {
      throw new Error(
        "Para --remote debes pasar --config con una copia temporal de wrangler.toml fuera del repo.",
      );
    }
    if (!existsSync(options.config)) {
      throw new Error(
        `No existe el archivo de configuración: ${options.config}`,
      );
    }
    if (isInside(repoRoot, options.config)) {
      throw new Error(
        "--config debe estar fuera del repositorio; no se permite una copia temporal dentro del repo.",
      );
    }
    const productionTarget =
      isProductionDatabase(options.database) || options.env === "production";
    if (productionTarget && !options.yesProduction) {
      throw new Error(
        "Destino de producción detectado. Repite con --yes-production solo si estás seguro.",
      );
    }
  }

  const unknownPublishIds = findUnknownPublishIds(
    parsed.entries,
    options.publishIds,
  );
  if (unknownPublishIds.length > 0) {
    throw new Error(
      `--publish contiene ids que no están en el archivo: ${unknownPublishIds.join(", ")}.`,
    );
  }

  if (isInside(repoRoot, options.backupDir)) {
    throw new Error(
      "El respaldo debe guardarse fuera del repositorio. Usa --backup-dir con una ruta externa.",
    );
  }

  mkdirSync(options.backupDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = join(
    options.backupDir,
    `${options.database}-${timestamp}.json`,
  );
  console.log(`\nRespaldo previo: ${backupPath}`);
  runKbExport(options, backupPath);
  if (!existsSync(backupPath)) {
    throw new Error("El respaldo no se creó; se canceló la importación.");
  }

  const statements = buildMergeStatements(parsed.entries, options.publishIds);
  runWrangler(options, statements.join("\n"));
  console.log(
    `\nImportación completada: ${parsed.entries.length} ficha(s) insertadas o actualizadas en ${options.database}.`,
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
