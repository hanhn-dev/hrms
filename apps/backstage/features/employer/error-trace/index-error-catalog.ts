import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveErrorTraceRoots, rootExists } from "./roots.ts";
import { scanLocalRoot } from "./scan-local.ts";
import type { ErrorCatalog, ErrorCatalogEntry } from "./types.ts";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
// features/employer/error-trace → apps/backstage/content/error-trace
const output = path.join(scriptDir, "..", "..", "..", "content", "error-trace", "error-catalog.json");

const entry = process.argv[1]?.replace(/\\/g, "/");
if (entry?.endsWith("index-error-catalog.ts")) {
  main();
}

function argument(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function printHelp(): void {
  console.log(`Scan SourceCode + HRMS-DATABASE for client-facing error strings and write a reusable catalog.

Usage:
  npm run index:error-catalog --workspace=apps/backstage
  npm run index:error-catalog --workspace=apps/backstage -- --source <path> --db <path>
  npm run index:error-catalog -- -h

What it collects (per entry):
  message, path, line, layer, functionName, procedureName,
  conditionSummary, conditionExcerpt, featureHint, tables, snippet

Output (gitignored):
  ${output}

Roots (override with flags or env):
  --source / HRMS_SOURCE_ROOT   default: d:\\\\TDG HRMS\\\\SourceCode
  --db     / HRMS_DB_ROOT       default: d:\\\\TDG HRMS DB

Rebuild after SourceCode or SQL script changes, then use Error Trace in Backstage
(/employers/{id}/error-trace) or load the JSON for reproduce / data-setup tooling.
`);
}

function main(): void {
  if (hasFlag("--help") || hasFlag("-h")) {
    printHelp();
    return;
  }
  writeCatalog();
}

function writeCatalog(): void {
  const roots = resolveErrorTraceRoots({
    source: argument("--source"),
    db: argument("--db"),
  });

  if (!rootExists(roots.sourceRoot) && !rootExists(roots.dbRoot)) {
    throw new Error(
      `Neither source nor db root exists. Pass --source / --db or set HRMS_SOURCE_ROOT / HRMS_DB_ROOT. Tried ${roots.sourceRoot} and ${roots.dbRoot}.`,
    );
  }

  const entries: ErrorCatalogEntry[] = [];
  let filesScanned = 0;
  let truncated = false;

  if (rootExists(roots.sourceRoot)) {
    const sourceScan = scanLocalRoot({
      root: roots.sourceRoot,
      sourceRoot: "source",
    });
    entries.push(...sourceScan.entries);
    filesScanned += sourceScan.filesScanned;
    truncated = truncated || sourceScan.truncated;
    console.log(
      `Source: scanned ${sourceScan.filesScanned} files → ${sourceScan.entries.length} entries${sourceScan.truncated ? " (truncated)" : ""}`,
    );
  } else {
    console.warn(`Source root missing: ${roots.sourceRoot}`);
  }

  const dbScanRoot = existsSync(path.join(roots.dbRoot, "HRMS-DATABASE"))
    ? path.join(roots.dbRoot, "HRMS-DATABASE")
    : roots.dbRoot;
  if (rootExists(dbScanRoot)) {
    const dbScan = scanLocalRoot({
      root: dbScanRoot,
      sourceRoot: "db",
    });
    const prefixed =
      dbScanRoot === roots.dbRoot
        ? dbScan.entries
        : dbScan.entries.map((row) => ({
            ...row,
            path: `HRMS-DATABASE/${row.path}`.replace(/\/+/g, "/"),
          }));
    entries.push(...prefixed);
    filesScanned += dbScan.filesScanned;
    truncated = truncated || dbScan.truncated;
    console.log(
      `Database: scanned ${dbScan.filesScanned} files → ${prefixed.length} entries${dbScan.truncated ? " (truncated)" : ""}`,
    );
  } else {
    console.warn(`DB root missing: ${dbScanRoot}`);
  }

  // Dedupe by id
  const byId = new Map<string, ErrorCatalogEntry>();
  for (const row of entries) {
    byId.set(row.id, row);
  }
  const unique = [...byId.values()].sort((left, right) => {
    const pathCmp = left.path.localeCompare(right.path);
    if (pathCmp !== 0) {
      return pathCmp;
    }
    return left.line - right.line || left.message.localeCompare(right.message);
  });

  const byLayer = unique.reduce(
    (acc, row) => {
      acc[row.layer] = (acc[row.layer] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const catalog: ErrorCatalog = {
    generatedAt: new Date().toISOString(),
    sourceRoot: roots.sourceRoot,
    dbRoot: roots.dbRoot,
    entryCount: unique.length,
    entries: unique,
  };

  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, `${JSON.stringify(catalog)}\n`);
  console.log(
    `Wrote ${unique.length} entries from ${filesScanned} files to ${output}${truncated ? " (scan truncated)" : ""}`,
  );
  console.log(
    `Layers: ${Object.entries(byLayer)
      .map(([layer, count]) => `${layer}=${count}`)
      .join(", ")}`,
  );
}
