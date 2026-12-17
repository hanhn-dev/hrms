import { z } from "zod";

export const ERROR_LAYERS = ["ui", "api", "database", "unknown"] as const;
export type ErrorLayer = (typeof ERROR_LAYERS)[number];

export const ERROR_HIT_SOURCES = ["catalog", "azure", "local", "live"] as const;
export type ErrorHitSource = (typeof ERROR_HIT_SOURCES)[number];

export const ERROR_SOURCE_ROOTS = ["source", "db"] as const;
export type ErrorSourceRoot = (typeof ERROR_SOURCE_ROOTS)[number];

export const errorCatalogEntrySchema = z.object({
  id: z.string().min(1),
  /** Client-facing error text as it appears in source. */
  message: z.string().min(1),
  path: z.string().min(1),
  line: z.number().int().positive(),
  layer: z.enum(ERROR_LAYERS),
  sourceRoot: z.enum(ERROR_SOURCE_ROOTS),
  /** Nearest enclosing function / procedure / method. */
  functionName: z.string().nullable(),
  snippet: z.string(),
  /** Short heuristic of when this branch fires. */
  conditionSummary: z.string(),
  /** Source window around the guard / emit site (for reproduce setup). */
  conditionExcerpt: z.string(),
  featureHint: z.string().nullable(),
  /** SQL procedure when known (often same as functionName for .sql). */
  procedureName: z.string().nullable(),
  tables: z.array(z.string()),
});

export type ErrorCatalogEntry = z.infer<typeof errorCatalogEntrySchema>;

export const errorCatalogSchema = z.object({
  generatedAt: z.string().min(1),
  sourceRoot: z.string(),
  dbRoot: z.string(),
  entryCount: z.number().int().nonnegative(),
  entries: z.array(errorCatalogEntrySchema),
});

export type ErrorCatalog = z.infer<typeof errorCatalogSchema>;

export type ErrorTraceHit = ErrorCatalogEntry & {
  source: ErrorHitSource;
  score: number;
};

export type ConditionWindow = {
  startLine: number;
  endLine: number;
  excerpt: string;
};

export const MIN_ERROR_MESSAGE_LENGTH = 12;
export const ERROR_CATALOG_SEARCH_LIMIT = 50;
export const LIVE_CONTENT_SEARCH_LIMIT = 25;
