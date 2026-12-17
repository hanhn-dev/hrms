import {
  ERROR_CATALOG_SEARCH_LIMIT,
  type ErrorCatalog,
  type ErrorCatalogEntry,
  type ErrorTraceHit,
} from "./types.ts";

/** Tiny words that match almost every path/message and create false filename hits. */
const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "of",
  "to",
  "in",
  "on",
  "for",
  "and",
  "or",
  "is",
  "are",
  "was",
  "be",
  "by",
  "as",
  "at",
  "from",
  "with",
  "this",
  "that",
  "it",
  "not",
  "no",
  "do",
  "does",
  "did",
  "can",
  "could",
  "please",
  "error",
  "message",
]);

function normalizeQuery(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^["'`]+|["'`]+$/g, "");
}

function significantWords(query: string): string[] {
  return query
    .split(/[^a-z0-9']+/i)
    .map((word) => word.trim().toLowerCase())
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
}

export type SearchErrorCatalogOptions = {
  limit?: number;
  /** When true, only messages equal to the query (case-insensitive, trimmed quotes). */
  exactMatch?: boolean;
};

/**
 * Score only against the error *message* text (and snippet), never the file path.
 * Path/filename matches caused false hits like ProcessMyDetailsUpdate.test for
 * "Couldn't process the update."
 */
function scoreEntry(
  entry: ErrorCatalogEntry,
  query: string,
  words: string[],
  exactMatch: boolean,
): number {
  const message = entry.message.toLowerCase();
  if (exactMatch) {
    return message === query ? 1000 : 0;
  }

  const snippet = entry.snippet.toLowerCase();
  const haystack = `${message}\n${snippet}`;

  if (message === query) {
    return 1000;
  }
  if (message.includes(query)) {
    return 900 + Math.min(80, query.length);
  }
  if (haystack.includes(query)) {
    return 850 + Math.min(40, query.length);
  }
  if (words.length === 0) {
    return 0;
  }
  const messageHits = words.filter((word) => message.includes(word)).length;
  if (messageHits === words.length) {
    return 700 + words.length * 15 + Math.min(30, query.length);
  }
  // Require at least two significant words in the message, or one long distinctive word.
  if (messageHits >= 2 || (messageHits === 1 && (words.find((w) => message.includes(w))?.length ?? 0) >= 8)) {
    return 400 + messageHits * 40;
  }
  return 0;
}

export function searchErrorCatalog(
  catalog: ErrorCatalog,
  rawQuery: string,
  options: SearchErrorCatalogOptions = {},
): ErrorTraceHit[] {
  const limit = options.limit ?? ERROR_CATALOG_SEARCH_LIMIT;
  const exactMatch = options.exactMatch === true;
  const query = normalizeQuery(rawQuery);
  if (query.length < 2) {
    return [];
  }
  const words = exactMatch ? [] : significantWords(query);

  const hits: ErrorTraceHit[] = [];
  for (const entry of catalog.entries) {
    const score = scoreEntry(entry, query, words, exactMatch);
    if (score <= 0) {
      continue;
    }
    hits.push({ ...entry, source: "catalog", score });
  }

  hits.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    return left.path.localeCompare(right.path) || left.line - right.line;
  });
  return hits.slice(0, limit);
}

export function dedupeErrorHits(hits: readonly ErrorTraceHit[]): ErrorTraceHit[] {
  const seen = new Set<string>();
  const out: ErrorTraceHit[] = [];
  for (const hit of hits) {
    const key = `${hit.path.toLowerCase()}\0${hit.line}\0${hit.message.toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(hit);
  }
  return out;
}
