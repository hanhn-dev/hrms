/** Feature ids for Ops Desk / Error Trace repro packs (kept in sync with @hrms/db). */
export const REPRO_FEATURE_IDS = [
  "identity",
  "access",
  "login",
  "workflows",
  "uploads",
  "leave",
  "fields",
  "settings",
  "menu",
  "my-details",
  "separation",
] as const;

export type ReproFeatureId = (typeof REPRO_FEATURE_IDS)[number];

export function listReproPackLabels(): Array<{
  feature: ReproFeatureId;
  label: string;
}> {
  return [
    { feature: "identity", label: "Identity" },
    { feature: "access", label: "Access" },
    { feature: "login", label: "Login" },
    { feature: "workflows", label: "Workflows" },
    { feature: "uploads", label: "Uploads" },
    { feature: "leave", label: "Leave" },
    { feature: "fields", label: "Fields" },
    { feature: "settings", label: "Settings" },
    { feature: "menu", label: "Menu" },
    { feature: "my-details", label: "My Details" },
    { feature: "separation", label: "Separation" },
  ];
}
