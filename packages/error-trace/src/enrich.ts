import { extractDataPreconditions, type DataPrecondition } from "./data-preconditions.ts";
import { buildReproducePlan, type ReproducePlan } from "./reproduce-plan.ts";
import { lookupReproduceRecipe, type ReproduceRecipe } from "./reproduce-recipes.ts";
import {
  resolveSetupFeatures,
  type ResolvedSetupFeatures,
} from "./resolve-setup-features.ts";
import type { ErrorCatalogEntry, ErrorTraceHit } from "./types.ts";

export type EnrichedErrorHit = ErrorTraceHit & {
  preconditions: DataPrecondition[];
  plan: ReproducePlan;
  recipe: ReproduceRecipe;
  routing: ResolvedSetupFeatures;
};

export function enrichErrorHit(
  hit: ErrorCatalogEntry & { source: ErrorTraceHit["source"]; score: number },
  options: {
    employerId?: number | null;
    employmentNumber?: string | null;
  } = {},
): EnrichedErrorHit {
  const routing = resolveSetupFeatures({
    featureHint: hit.featureHint,
    path: hit.path,
    message: hit.message,
    procedureName: hit.procedureName,
    functionName: hit.functionName,
    employmentNumber: options.employmentNumber,
  });
  const preconditions = extractDataPreconditions({
    message: hit.message,
    conditionExcerpt: hit.conditionExcerpt,
    tables: hit.tables,
  });
  const plan = buildReproducePlan({
    message: hit.message,
    layer: hit.layer,
    conditionExcerpt: hit.conditionExcerpt,
    conditionSummary: hit.conditionSummary,
    tables: hit.tables,
    procedureName: hit.procedureName,
    featureHint: hit.featureHint,
    employerId: options.employerId ?? null,
    employmentNumber: options.employmentNumber,
  });
  const recipe = lookupReproduceRecipe({
    message: hit.message,
    feature: routing.primaryFeature,
    subjectKind: routing.subjectKind,
    procedureName: hit.procedureName,
    functionName: hit.functionName,
    path: hit.path,
  });
  return {
    ...hit,
    preconditions,
    plan,
    recipe,
    routing,
  };
}

export function enrichErrorHits(
  hits: readonly ErrorTraceHit[],
  options: {
    employerId?: number | null;
    employmentNumber?: string | null;
    /** Enrich only the first N hits (default: all). */
    limit?: number;
  } = {},
): Array<ErrorTraceHit | EnrichedErrorHit> {
  const limit = options.limit ?? hits.length;
  return hits.map((hit, index) => {
    if (index >= limit) {
      return hit;
    }
    return enrichErrorHit(hit, options);
  });
}
