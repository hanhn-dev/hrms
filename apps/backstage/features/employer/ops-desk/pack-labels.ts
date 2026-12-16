import type { ReproFeatureId } from "@hrms/db";

/** Client-safe pack labels (no Prisma). Keep in sync with @hrms/db repro registry. */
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
