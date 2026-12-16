import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { buildCatalogEntry, extractMessageCandidates } from "./extract-messages.ts";
import type { ErrorCatalogEntry, ErrorSourceRoot } from "./types.ts";

const SCAN_EXTENSIONS = new Set([".js", ".ts", ".tsx", ".cs", ".sql", ".aspx", ".resx"]);
const SKIP_DIR_NAMES = new Set([
  "node_modules",
  "bin",
  "obj",
  "build",
  ".git",
  ".vs",
  "dist",
  "coverage",
  "packages",
  "__tests__",
]);

const MAX_FILE_BYTES = 1_500_000;
const DEFAULT_MAX_FILES = 40_000;
const DEFAULT_MAX_ENTRIES = 25_000;

export type ScanLocalOptions = {
  root: string;
  sourceRoot: ErrorSourceRoot;
  maxFiles?: number;
  maxEntries?: number;
  /** When set, only keep candidates whose message contains this query (case-insensitive). */
  queryContains?: string;
};

export type ScanLocalResult = {
  entries: ErrorCatalogEntry[];
  filesScanned: number;
  truncated: boolean;
};

function decodeText(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return bytes.subarray(2).toString("utf16le");
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const swapped = Buffer.from(bytes.subarray(2));
    swapped.swap16();
    return swapped.toString("utf16le");
  }
  const text = bytes.toString("utf8");
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function shouldSkipDir(name: string): boolean {
  const lower = name.toLowerCase();
  if (SKIP_DIR_NAMES.has(lower)) {
    return true;
  }
  if (lower.endsWith(".min.js") || lower.includes(".bundle.")) {
    return true;
  }
  return false;
}

function walkFiles(root: string, maxFiles: number): { files: string[]; truncated: boolean } {
  const files: string[] = [];
  const stack = [root];
  let truncated = false;

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (shouldSkipDir(entry.name)) {
          continue;
        }
        stack.push(path.join(current, entry.name));
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (!SCAN_EXTENSIONS.has(ext)) {
        continue;
      }
      const lowerName = entry.name.toLowerCase();
      if (lowerName.endsWith(".min.js") || lowerName.includes(".bundle.")) {
        continue;
      }
      files.push(path.join(current, entry.name));
      if (files.length >= maxFiles) {
        truncated = true;
        return { files, truncated };
      }
    }
  }
  return { files, truncated };
}

export function scanLocalRoot(options: ScanLocalOptions): ScanLocalResult {
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const query = options.queryContains?.trim().toLowerCase() ?? "";

  if (!existsSync(options.root)) {
    return { entries: [], filesScanned: 0, truncated: false };
  }

  const walked = walkFiles(options.root, maxFiles);
  const entries: ErrorCatalogEntry[] = [];
  let truncated = walked.truncated;

  for (const fullPath of walked.files) {
    let stat;
    try {
      stat = statSync(fullPath);
    } catch {
      continue;
    }
    if (stat.size <= 0 || stat.size > MAX_FILE_BYTES) {
      continue;
    }
    let text: string;
    try {
      text = decodeText(readFileSync(fullPath));
    } catch {
      continue;
    }
    const relativePath = path.relative(options.root, fullPath).replace(/\\/g, "/");
    const candidates = extractMessageCandidates(relativePath, text);
    for (const candidate of candidates) {
      if (query.length > 0 && !candidate.message.toLowerCase().includes(query)) {
        continue;
      }
      entries.push(
        buildCatalogEntry({
          relativePath,
          text,
          message: candidate.message,
          line: candidate.line,
          sourceRoot: options.sourceRoot,
        }),
      );
      if (entries.length >= maxEntries) {
        truncated = true;
        return {
          entries,
          filesScanned: walked.files.length,
          truncated,
        };
      }
    }
  }

  return {
    entries,
    filesScanned: walked.files.length,
    truncated,
  };
}

/** One-off local content search for a query string across both roots. */
export function searchLocalErrorSources(input: {
  sourceRoot: string;
  dbRoot: string;
  query: string;
  limit?: number;
}): ErrorCatalogEntry[] {
  const query = input.query.trim();
  if (query.length < 2) {
    return [];
  }
  const limit = input.limit ?? 50;
  const sourceHits = scanLocalRoot({
    root: input.sourceRoot,
    sourceRoot: "source",
    queryContains: query,
    maxFiles: 20_000,
    maxEntries: limit,
  });
  const remaining = Math.max(0, limit - sourceHits.entries.length);
  const dbHits =
    remaining > 0
      ? scanLocalRoot({
          root: path.join(input.dbRoot, "HRMS-DATABASE"),
          sourceRoot: "db",
          queryContains: query,
          maxFiles: 20_000,
          maxEntries: remaining,
        })
      : { entries: [], filesScanned: 0, truncated: false };

  // Prefer DB HRMS-DATABASE folder; if missing, scan dbRoot itself
  let dbEntries = dbHits.entries;
  if (dbEntries.length === 0 && existsSync(input.dbRoot) && !existsSync(path.join(input.dbRoot, "HRMS-DATABASE"))) {
    dbEntries = scanLocalRoot({
      root: input.dbRoot,
      sourceRoot: "db",
      queryContains: query,
      maxFiles: 20_000,
      maxEntries: remaining,
    }).entries;
  }

  return [...sourceHits.entries, ...dbEntries].slice(0, limit);
}
