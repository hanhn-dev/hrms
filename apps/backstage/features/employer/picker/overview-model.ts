import type { ModuleFeatureRow, ModuleFeatureSummary, TenantTotals } from "@hrms/db";

export type ModuleHighlight = {
  label: string;
  moduleName: string;
  detail: string;
};

const countFormat = new Intl.NumberFormat("en-US");

export function formatCount(value: number): string {
  return countFormat.format(value);
}

/** Whole-number share of `whole`. Zero when there is nothing to divide by. */
export function percentOf(part: number, whole: number): number {
  if (whole <= 0 || part <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((part / whole) * 100));
}

/** Highest `key` first, ties by name. Returns at most `limit` rows. */
export function rankModules(
  modules: readonly ModuleFeatureRow[],
  key: "featureCount" | "employerCount",
  limit = Number.POSITIVE_INFINITY,
): ModuleFeatureRow[] {
  return [...modules]
    .sort((a, b) => b[key] - a[key] || a.moduleName.localeCompare(b.moduleName))
    .slice(0, limit);
}

/** Every search word of 2+ characters must appear in the module name or id. */
export function filterModules(
  modules: readonly ModuleFeatureRow[],
  query: string,
): ModuleFeatureRow[] {
  const words = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length >= 2);
  if (words.length === 0) {
    return [...modules];
  }
  return modules.filter((row) => {
    const text = `${row.moduleName} ${row.moduleId}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** Modules licensed by at least `share` of active employers. */
export function coreModuleCount(
  modules: readonly ModuleFeatureRow[],
  activeEmployers: number,
  share = 0.9,
): number {
  if (activeEmployers <= 0) {
    return 0;
  }
  return modules.filter((row) => row.employerCount / activeEmployers >= share).length;
}

export function overviewHeadline(summary: ModuleFeatureSummary, totals: TenantTotals): string {
  return `${formatCount(summary.moduleCount)} modules and ${formatCount(summary.featureCount)} features serving ${formatCount(totals.activeEmployerCount)} active employers and ${formatCount(totals.activeEmployeeCount)} active employees.`;
}

export function moduleHighlights(summary: ModuleFeatureSummary): ModuleHighlight[] {
  const byAdoption = rankModules(summary.modules, "employerCount");
  const byFeatures = rankModules(summary.modules, "featureCount", 1);
  const highlights: ModuleHighlight[] = [];
  const most = byAdoption[0];
  if (most) {
    highlights.push({
      label: "Most adopted",
      moduleName: most.moduleName,
      detail: `${formatCount(most.employerCount)} employers`,
    });
  }
  const largest = byFeatures[0];
  if (largest) {
    highlights.push({
      label: "Largest module",
      moduleName: largest.moduleName,
      detail: `${formatCount(largest.featureCount)} features`,
    });
  }
  const least = byAdoption.at(-1);
  if (least && least !== most) {
    highlights.push({
      label: "Least adopted",
      moduleName: least.moduleName,
      detail: `${formatCount(least.employerCount)} employers`,
    });
  }
  return highlights;
}
