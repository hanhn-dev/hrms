import { createHash } from "node:crypto";
import {
  extractConditionWindow,
  extractContainingFunction,
  extractProcedureName,
  extractTableNames,
  featureHintFromPath,
  snippetAroundLine,
  summarizeCondition,
} from "./heuristics.ts";
import type { ErrorCatalogEntry, ErrorTraceHit } from "./types.ts";

export type LiveProcedureMatch = {
  schema: string;
  name: string;
  definition: string;
};

function findMessageLine(definition: string, query: string): number {
  const needle = query.trim().toLowerCase();
  const lines = definition.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    if ((lines[i] ?? "").toLowerCase().includes(needle)) {
      return i + 1;
    }
  }
  return 1;
}

function clip(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  return `${text.slice(0, max - 1)}…`;
}

/**
 * Build a catalog-shaped hit from a live OBJECT_DEFINITION / sql_modules match.
 */
export function liveMatchToCatalogEntry(
  match: LiveProcedureMatch,
  query: string,
): ErrorCatalogEntry {
  const path = `${match.schema}.${match.name}`;
  const line = findMessageLine(match.definition, query);
  const window = extractConditionWindow(match.definition, line);
  const excerpt = clip(window.excerpt, 1_200);
  const haystack = `${path}\n${excerpt}\n${query}`;
  const functionName =
    extractContainingFunction(path, match.definition, line) ?? match.name;
  const procedureName = extractProcedureName(path, haystack) ?? match.name;
  const messageLine = (match.definition.split(/\r?\n/)[line - 1] ?? "").trim();
  const message =
    query.trim().length >= 12
      ? query.trim()
      : messageLine.length >= 12
        ? messageLine.slice(0, 400)
        : query.trim();

  return {
    id: createHash("sha1")
      .update(`live\0${path}\0${line}\0${message}`)
      .digest("hex")
      .slice(0, 16),
    message,
    path,
    line,
    layer: "database",
    sourceRoot: "db",
    functionName,
    snippet: clip(snippetAroundLine(match.definition, line), 400),
    conditionSummary: summarizeCondition(excerpt),
    conditionExcerpt: excerpt,
    featureHint: featureHintFromPath(path, haystack),
    procedureName,
    tables: extractTableNames(excerpt),
  };
}

export function liveMatchToHit(
  match: LiveProcedureMatch,
  query: string,
  score = 800,
): ErrorTraceHit {
  return {
    ...liveMatchToCatalogEntry(match, query),
    source: "live",
    score,
  };
}
