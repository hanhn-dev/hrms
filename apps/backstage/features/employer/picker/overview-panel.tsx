"use client";

import type { ModuleFeatureSummary, TenantTotals } from "@hrms/db";
import { ModuleCatalog } from "@/features/employer/picker/module-catalog";
import { OverviewHero } from "@/features/employer/picker/overview-hero";
import { OverviewInsights } from "@/features/employer/picker/overview-insights";
import { OverviewKpis } from "@/features/employer/picker/overview-kpis";

export function OverviewPanel({
  environment,
  summary,
  totals,
  queryScript,
}: {
  environment: string;
  summary: ModuleFeatureSummary;
  totals: TenantTotals;
  queryScript: string;
}): React.JSX.Element {
  return (
    <>
      <OverviewHero environment={environment} summary={summary} totals={totals} />
      <OverviewKpis summary={summary} totals={totals} />
      <OverviewInsights summary={summary} totals={totals} />
      <ModuleCatalog
        activeEmployers={totals.activeEmployerCount}
        queryScript={queryScript}
        summary={summary}
      />
    </>
  );
}
