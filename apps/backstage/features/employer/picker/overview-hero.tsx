"use client";

import type { ModuleFeatureSummary, TenantTotals } from "@hrms/db";
import { theme } from "antd";
import { overviewHeadline } from "@/features/employer/picker/overview-model";

export function OverviewHero({
  environment,
  summary,
  totals,
}: {
  environment: string;
  summary: ModuleFeatureSummary;
  totals: TenantTotals;
}): React.JSX.Element {
  const { token } = theme.useToken();
  return (
    <section
      className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm"
      style={{
        background: `linear-gradient(135deg, ${token.blue7} 0%, ${token.geekblue6} 55%, ${token.purple6} 100%)`,
        borderRadius: token.borderRadiusLG,
        color: token.colorWhite,
      }}
    >
      <span
        className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide opacity-90"
        style={{ background: "rgba(255, 255, 255, 0.16)" }}
      >
        {environment}
      </span>
      <p className="m-0 min-w-0 flex-1 leading-snug opacity-95">{overviewHeadline(summary, totals)}</p>
    </section>
  );
}
