import type { ReproFeatureId } from "@hrms/db";
import { listReproPackLabels } from "@/features/employer/ops-desk/pack-labels";
import { featureHintFromPath } from "@/features/employer/error-trace/heuristics";

const EMPLOYEE_SCOPED = new Set<ReproFeatureId>([
  "leave",
  "login",
  "access",
  "workflows",
  "uploads",
  "my-details",
  "separation",
]);

const EMPLOYER_SCOPED = new Set<ReproFeatureId>(["settings", "menu", "fields"]);

const ALL_FEATURES: readonly ReproFeatureId[] = listReproPackLabels().map(
  (item) => item.feature,
);

const PACK_LABELS = new Map(
  listReproPackLabels().map((item) => [item.feature, item.label] as const),
);

export type SetupSubjectKind = "employee" | "employer";

export type ResolvedSetupFeatures = {
  primaryFeature: ReproFeatureId | null;
  features: ReproFeatureId[];
  labels: string[];
  subjectKind: SetupSubjectKind;
  /** Human summary e.g. "Identity + Leave". */
  willApplyLabel: string;
};

function isKnownFeature(value: string): value is ReproFeatureId {
  return (ALL_FEATURES as readonly string[]).includes(value);
}

function labelFor(feature: ReproFeatureId): string {
  return PACK_LABELS.get(feature) ?? feature;
}

function derivePrimaryFeature(input: {
  featureHint: string | null;
  path: string;
  message: string;
  procedureName: string | null;
  functionName: string | null;
}): ReproFeatureId | null {
  const hint = input.featureHint?.trim() || null;
  if (hint && isKnownFeature(hint)) {
    return hint;
  }
  const haystack = [
    input.path,
    input.message,
    input.procedureName ?? "",
    input.functionName ?? "",
  ].join("\n");
  const derived = featureHintFromPath(input.path, haystack);
  if (derived && isKnownFeature(derived)) {
    return derived;
  }
  return null;
}

/**
 * Map a catalog hit to the Ops Desk repro feature package set to apply.
 */
export function resolveSetupFeatures(input: {
  featureHint: string | null;
  path: string;
  message: string;
  procedureName: string | null;
  functionName: string | null;
  /** When set on employer-scoped hits, also include identity for that employee. */
  employmentNumber?: string | null;
}): ResolvedSetupFeatures {
  const primaryFeature = derivePrimaryFeature(input);
  const hasEmployee = Boolean(input.employmentNumber?.trim());

  if (!primaryFeature) {
    const features: ReproFeatureId[] = ["identity"];
    return {
      primaryFeature: null,
      features,
      labels: features.map(labelFor),
      subjectKind: "employee",
      willApplyLabel: features.map(labelFor).join(" + "),
    };
  }

  if (EMPLOYER_SCOPED.has(primaryFeature)) {
    const features: ReproFeatureId[] = hasEmployee
      ? ["identity", primaryFeature]
      : [primaryFeature];
    return {
      primaryFeature,
      features,
      labels: features.map(labelFor),
      subjectKind: hasEmployee ? "employee" : "employer",
      willApplyLabel: features.map(labelFor).join(" + "),
    };
  }

  if (EMPLOYEE_SCOPED.has(primaryFeature) || primaryFeature === "identity") {
    const features: ReproFeatureId[] = [];
    if (primaryFeature !== "identity") {
      features.push("identity");
    }
    features.push(primaryFeature);
    return {
      primaryFeature,
      features,
      labels: features.map(labelFor),
      subjectKind: "employee",
      willApplyLabel: features.map(labelFor).join(" + "),
    };
  }

  const features: ReproFeatureId[] = ["identity"];
  return {
    primaryFeature,
    features,
    labels: features.map(labelFor),
    subjectKind: "employee",
    willApplyLabel: features.map(labelFor).join(" + "),
  };
}

export function isEmployeeScopedFeature(feature: ReproFeatureId | null): boolean {
  if (!feature) {
    return true;
  }
  return EMPLOYEE_SCOPED.has(feature) || feature === "identity";
}
