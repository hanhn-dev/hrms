/**
 * Browser-safe entry. Do not re-export modules that import `node:fs` / `node:path`
 * / `node:crypto` — Backstage client components import this barrel.
 * Node-only APIs live in `./server.ts` (`@hrms/error-trace/server`).
 */
export {
  ERROR_LAYERS,
  ERROR_HIT_SOURCES,
  ERROR_SOURCE_ROOTS,
  errorCatalogEntrySchema,
  errorCatalogSchema,
  MIN_ERROR_MESSAGE_LENGTH,
  ERROR_CATALOG_SEARCH_LIMIT,
  LIVE_CONTENT_SEARCH_LIMIT,
  type ErrorLayer,
  type ErrorHitSource,
  type ErrorSourceRoot,
  type ErrorCatalogEntry,
  type ErrorCatalog,
  type ErrorTraceHit,
  type ConditionWindow,
} from "./types.ts";

export {
  classifyLayer,
  extractConditionWindow,
  summarizeCondition,
  featureHintFromPath,
  extractProcedureName,
  extractContainingFunction,
  extractTableNames,
  snippetAroundLine,
} from "./heuristics.ts";

export {
  searchErrorCatalog,
  dedupeErrorHits,
  type SearchErrorCatalogOptions,
} from "./catalog-search.ts";

export { describeErrorOrigin, type ErrorOrigin } from "./origin.ts";

export {
  extractDataPreconditions,
  type DataPrecondition,
  type DataPreconditionKind,
} from "./data-preconditions.ts";

export {
  buildReproducePlan,
  buildReproduceToolLinks,
  type ReproducePlan,
  type ReproducePlanStep,
  type ReproduceToolLink,
} from "./reproduce-plan.ts";

export {
  REPRO_FEATURE_IDS,
  listReproPackLabels,
  type ReproFeatureId,
} from "./feature-ids.ts";

export {
  resolveSetupFeatures,
  isEmployeeScopedFeature,
  type SetupSubjectKind,
  type ResolvedSetupFeatures,
} from "./resolve-setup-features.ts";

export {
  lookupReproduceRecipe,
  type ReproduceRecipe,
} from "./reproduce-recipes.ts";

export {
  enrichErrorHit,
  enrichErrorHits,
  type EnrichedErrorHit,
} from "./enrich.ts";
