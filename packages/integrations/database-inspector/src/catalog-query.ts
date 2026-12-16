import type { CatalogQuery, DatabaseObjectSummary } from './types.js';

export const DEFAULT_CATALOG_LIMIT = 100;
export const MAX_CATALOG_LIMIT = 500;

/** Ignore searches shorter than 2 characters (same spirit as @hrms/db search). */
export function normalizeNameContains(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.length < 2) {
    return undefined;
  }

  return trimmed.toLowerCase();
}

/** Clamp an explicit limit. Returns undefined when the caller omitted limit (no cap). */
export function clampCatalogLimit(limit: number | undefined): number | undefined {
  if (limit === undefined || !Number.isFinite(limit)) {
    return undefined;
  }

  return Math.min(MAX_CATALOG_LIMIT, Math.max(1, Math.trunc(limit)));
}

export function applyCatalogNameAndLimit(
  objects: readonly DatabaseObjectSummary[],
  query: CatalogQuery = {},
): {
  objects: DatabaseObjectSummary[];
  truncated: boolean;
  warnings: string[];
} {
  const nameContains = normalizeNameContains(query.nameContains);
  const limit = clampCatalogLimit(query.limit);

  const filtered = nameContains
    ? objects.filter((object) => object.name.toLowerCase().includes(nameContains))
    : [...objects];

  if (limit === undefined) {
    return {
      objects: filtered,
      truncated: false,
      warnings: [],
    };
  }

  const truncated = filtered.length > limit;
  const limited = truncated ? filtered.slice(0, limit) : filtered;
  const warnings = truncated
    ? [`Catalog results truncated to ${limit} objects. Narrow with nameContains, schema, or kinds.`]
    : [];

  return {
    objects: limited,
    truncated,
    warnings,
  };
}
