import { searchErrorCatalog, dedupeErrorHits } from "./catalog-search.ts";
import { enrichErrorHits, type EnrichedErrorHit } from "./enrich.ts";
import { loadErrorCatalog } from "./load-catalog.ts";
import { liveMatchToHit, type LiveProcedureMatch } from "./live-hit.ts";
import { resolveErrorTraceRoots } from "./roots.ts";
import { searchLocalErrorSources } from "./scan-local.ts";
import {
  ERROR_CATALOG_SEARCH_LIMIT,
  LIVE_CONTENT_SEARCH_LIMIT,
  type ErrorTraceHit,
} from "./types.ts";

export type TraceErrorOptions = {
  query: string;
  exactMatch?: boolean;
  limit?: number;
  /** When true (default), run local scan if catalog has no hits. */
  includeLocalScan?: boolean;
  /** When true (default), use live DB matches when still no hits. */
  includeLiveDb?: boolean;
  /** Attach plan/recipe/routing (default true for top hits). */
  enrichPlan?: boolean;
  enrichLimit?: number;
  employerId?: number | null;
  employmentNumber?: string | null;
  catalogPath?: string | null;
  cwd?: string;
  env?: Record<string, string | undefined>;
  /** Injected live SP text matches from the connected database. */
  liveMatches?: readonly LiveProcedureMatch[];
};

export type TraceErrorResult = {
  hits: Array<ErrorTraceHit | EnrichedErrorHit>;
  catalogError: string | null;
  catalogGeneratedAt: string | null;
  catalogEntryCount: number | null;
  catalogPath: string;
  localSearched: boolean;
  liveSearched: boolean;
  liveNotes: string[];
  exactMatch: boolean;
};

/**
 * Catalog → optional local filesystem scan → optional live DB matches.
 */
export function traceError(options: TraceErrorOptions): TraceErrorResult {
  const exactMatch = options.exactMatch === true;
  const limit = Math.min(
    Math.max(1, options.limit ?? ERROR_CATALOG_SEARCH_LIMIT),
    ERROR_CATALOG_SEARCH_LIMIT,
  );
  const includeLocalScan = options.includeLocalScan !== false;
  const includeLiveDb = options.includeLiveDb !== false;
  const enrichPlan = options.enrichPlan !== false;
  const liveNotes: string[] = [];
  const cwd = options.cwd ?? process.cwd();
  const env = options.env ?? process.env;

  const loaded = loadErrorCatalog(cwd, {
    env,
    catalogPath: options.catalogPath,
  });

  let hits: ErrorTraceHit[] = [];
  if (loaded.catalog) {
    hits = searchErrorCatalog(loaded.catalog, options.query, {
      limit,
      exactMatch,
    });
  }

  let localSearched = false;
  if (hits.length === 0 && includeLocalScan) {
    localSearched = true;
    const roots = resolveErrorTraceRoots({}, env);
    const localEntries = searchLocalErrorSources({
      sourceRoot: roots.sourceRoot,
      dbRoot: roots.dbRoot,
      query: options.query,
      limit: LIVE_CONTENT_SEARCH_LIMIT,
    });
    hits = localEntries.map((entry) => ({
      ...entry,
      source: "local" as const,
      score: 750,
    }));
    if (localEntries.length === 0) {
      liveNotes.push(
        `Local scan found no matches under ${roots.sourceRoot} / ${roots.dbRoot}.`,
      );
    }
  }

  let liveSearched = false;
  if (hits.length === 0 && includeLiveDb) {
    liveSearched = true;
    const matches = options.liveMatches ?? [];
    if (matches.length === 0) {
      liveNotes.push(
        "No live stored-procedure text matches were provided for this query.",
      );
    } else {
      hits = matches.slice(0, limit).map((match, index) =>
        liveMatchToHit(match, options.query, 800 - index),
      );
    }
  }

  hits = dedupeErrorHits(hits).slice(0, limit);

  const enriched = enrichPlan
    ? enrichErrorHits(hits, {
        employerId: options.employerId,
        employmentNumber: options.employmentNumber,
        limit: options.enrichLimit ?? hits.length,
      })
    : hits;

  return {
    hits: enriched,
    catalogError: loaded.error,
    catalogGeneratedAt: loaded.catalog?.generatedAt ?? null,
    catalogEntryCount: loaded.catalog?.entryCount ?? null,
    catalogPath: loaded.path,
    localSearched,
    liveSearched,
    liveNotes,
    exactMatch,
  };
}
