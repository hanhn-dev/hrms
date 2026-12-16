"use server";

import { searchErrorCatalog, dedupeErrorHits } from "@/features/employer/error-trace/catalog-search";
import { loadErrorCatalog } from "@/features/employer/error-trace/load-catalog";
import { resolveErrorTraceRoots } from "@/features/employer/error-trace/roots";
import { searchLocalErrorSources } from "@/features/employer/error-trace/scan-local";
import {
  ERROR_CATALOG_SEARCH_LIMIT,
  LIVE_CONTENT_SEARCH_LIMIT,
  type ErrorTraceHit,
} from "@/features/employer/error-trace/types";
import { requireFeature } from "@/shared/auth";

export type ErrorTraceSearchInput = {
  query: string;
  exactMatch?: boolean;
};

export type ErrorTraceSearchResult = {
  hits: ErrorTraceHit[];
  catalogError: string | null;
  catalogGeneratedAt: string | null;
  catalogEntryCount: number | null;
  liveSearched: boolean;
  liveNotes: string[];
  exactMatch: boolean;
};

function normalizeSearchInput(input: string | ErrorTraceSearchInput): ErrorTraceSearchInput {
  if (typeof input === "string") {
    return { query: input, exactMatch: false };
  }
  return {
    query: input.query,
    exactMatch: input.exactMatch === true,
  };
}

function catalogSearchResult(input: ErrorTraceSearchInput): ErrorTraceSearchResult {
  const exactMatch = input.exactMatch === true;
  const loaded = loadErrorCatalog();
  if (!loaded.catalog) {
    return {
      hits: [],
      catalogError: loaded.error,
      catalogGeneratedAt: null,
      catalogEntryCount: null,
      liveSearched: false,
      liveNotes: [],
      exactMatch,
    };
  }
  const hits = searchErrorCatalog(loaded.catalog, input.query, {
    limit: ERROR_CATALOG_SEARCH_LIMIT,
    exactMatch,
  });
  return {
    hits,
    catalogError: null,
    catalogGeneratedAt: loaded.catalog.generatedAt,
    catalogEntryCount: loaded.catalog.entryCount,
    liveSearched: false,
    liveNotes: [],
    exactMatch,
  };
}

/** Search the prebuilt source catalog for a client-reported error string. */
export async function searchErrorTraceCatalog(
  input: string | ErrorTraceSearchInput,
): Promise<ErrorTraceSearchResult> {
  await requireFeature("employers");
  return catalogSearchResult(normalizeSearchInput(input));
}

/**
 * Catalog search plus a bounded local SourceCode / HRMS-DATABASE scan when the catalog misses.
 */
export async function searchErrorTraceWithLocalFallback(
  input: string | ErrorTraceSearchInput,
): Promise<ErrorTraceSearchResult> {
  await requireFeature("employers");
  const normalized = normalizeSearchInput(input);
  const trimmed = normalized.query.trim();
  const exactMatch = normalized.exactMatch === true;
  const catalogResult = catalogSearchResult({ query: trimmed, exactMatch });
  if (catalogResult.hits.length > 0) {
    return catalogResult;
  }

  const notes: string[] = [];
  if (catalogResult.catalogError) {
    notes.push(catalogResult.catalogError);
  } else {
    notes.push("Catalog had no hits; ran a local SourceCode / HRMS-DATABASE scan.");
  }

  const hits: ErrorTraceHit[] = [];
  try {
    const roots = resolveErrorTraceRoots();
    const localEntries = searchLocalErrorSources({
      sourceRoot: roots.sourceRoot,
      dbRoot: roots.dbRoot,
      query: trimmed,
      limit: LIVE_CONTENT_SEARCH_LIMIT,
    });
    const queryLower = trimmed.toLowerCase().replace(/^["'`]+|["'`]+$/g, "");
    for (const entry of localEntries) {
      if (exactMatch && entry.message.toLowerCase() !== queryLower) {
        continue;
      }
      hits.push({ ...entry, source: "local", score: exactMatch ? 1000 : 400 });
    }
    if (hits.length === 0) {
      notes.push(
        exactMatch
          ? "Local scan found no exact message matches."
          : "Local scan found no matching error strings.",
      );
    }
  } catch (error) {
    notes.push(
      error instanceof Error ? `Local search failed: ${error.message}` : "Local search failed.",
    );
  }

  return {
    hits: dedupeErrorHits(hits).slice(0, ERROR_CATALOG_SEARCH_LIMIT),
    catalogError: catalogResult.catalogError,
    catalogGeneratedAt: catalogResult.catalogGeneratedAt,
    catalogEntryCount: catalogResult.catalogEntryCount,
    liveSearched: true,
    liveNotes: notes,
    exactMatch,
  };
}
