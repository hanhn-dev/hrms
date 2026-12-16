import { extractAccessPackage } from "./packs/access";
import { extractFieldsPackage } from "./packs/fields";
import { extractIdentityPackage } from "./packs/identity";
import { extractLeavePackage } from "./packs/leave";
import { extractLoginPackage } from "./packs/login";
import { extractMenuPackage } from "./packs/menu";
import { extractMyDetailsPackage } from "./packs/my-details";
import { extractSeparationPackage } from "./packs/separation";
import { extractSettingsPackage } from "./packs/settings";
import { extractUploadsPackage } from "./packs/uploads";
import { extractWorkflowsPackage } from "./packs/workflows";
import type { ReproFeatureId, ReproPack } from "./types";

export const REPRO_PACKS: readonly ReproPack[] = [
  { feature: "identity", label: "Identity", extract: extractIdentityPackage },
  { feature: "access", label: "Access", extract: extractAccessPackage },
  { feature: "login", label: "Login", extract: extractLoginPackage },
  { feature: "workflows", label: "Workflows", extract: extractWorkflowsPackage },
  { feature: "uploads", label: "Uploads", extract: extractUploadsPackage },
  { feature: "leave", label: "Leave", extract: extractLeavePackage },
  { feature: "fields", label: "Fields", extract: extractFieldsPackage },
  { feature: "settings", label: "Settings", extract: extractSettingsPackage },
  { feature: "menu", label: "Menu", extract: extractMenuPackage },
  { feature: "my-details", label: "My Details", extract: extractMyDetailsPackage },
  { feature: "separation", label: "Separation", extract: extractSeparationPackage },
];

export function listReproPacks(): readonly ReproPack[] {
  return REPRO_PACKS;
}

export function reproPackByFeature(feature: ReproFeatureId): ReproPack | undefined {
  return REPRO_PACKS.find((pack) => pack.feature === feature);
}

export function selectReproPacks(
  features: readonly ReproFeatureId[] | null | undefined,
): ReproPack[] {
  if (!features || features.length === 0) {
    return [...REPRO_PACKS];
  }
  const wanted = new Set(features);
  // Identity always first when selected or when any employee pack is selected.
  const selected = REPRO_PACKS.filter((pack) => wanted.has(pack.feature));
  if (
    selected.some((pack) => pack.feature !== "identity") &&
    !selected.some((pack) => pack.feature === "identity") &&
    wanted.size > 0
  ) {
    const identity = REPRO_PACKS.find((pack) => pack.feature === "identity");
    if (identity) {
      return [identity, ...selected];
    }
  }
  return selected;
}
