import type { DiagnosticPack, DiagnosticScope } from "./types";

export function normalizeFeatureFilter(feature: string | null | undefined): string {
  const value = feature?.trim().toLowerCase() ?? "";
  if (value === "" || value === "all") {
    return "all";
  }
  return value;
}

export function diagnosticScopeOf(
  employmentNumber: string | null | undefined,
): DiagnosticScope {
  return employmentNumber?.trim() ? "employee" : "employer";
}

export function packMatchesScope(
  pack: DiagnosticPack,
  scope: DiagnosticScope,
): boolean {
  if (scope === "employer") {
    return pack.scopes.includes("employer");
  }
  return pack.scopes.includes("employee") || pack.scopes.includes("employer");
}

export function packMatchesFeature(
  pack: DiagnosticPack,
  feature: string,
): boolean {
  if (pack.alwaysOn) {
    return true;
  }
  if (feature === "all") {
    return true;
  }
  return pack.feature === feature;
}

export function selectDiagnosticPacks(
  packs: readonly DiagnosticPack[],
  input: {
    employmentNumber?: string | null;
    feature?: string | null;
  },
): DiagnosticPack[] {
  const scope = diagnosticScopeOf(input.employmentNumber);
  const feature = normalizeFeatureFilter(input.feature);
  return packs.filter(
    (pack) => packMatchesScope(pack, scope) && packMatchesFeature(pack, feature),
  );
}
