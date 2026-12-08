"use client";

import {
  AppstoreOutlined,
  BankOutlined,
  TeamOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import type { ModuleFeatureSummary, TenantTotals } from "@hrms/db";
import { Card, Progress, theme } from "antd";
import {
  coreModuleCount,
  formatCount,
  percentOf,
} from "@/features/employer/picker/overview-model";

type Accent = { solid: string; soft: string };

function KpiCard({
  accent,
  icon,
  label,
  value,
  footer,
  percent,
}: {
  accent: Accent;
  icon: React.ReactNode;
  label: string;
  value: string;
  footer: string;
  percent?: number;
}): React.JSX.Element {
  return (
    <Card hoverable className="h-full" styles={{ body: { padding: 20 } }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div
            className="mb-3 inline-flex size-10 items-center justify-center rounded-xl text-lg"
            style={{ background: accent.soft, color: accent.solid }}
          >
            {icon}
          </div>
          <div className="text-sm opacity-65">{label}</div>
          <div className="text-3xl font-semibold leading-tight tabular-nums">{value}</div>
        </div>
        {percent == null ? null : (
          <Progress
            percent={percent}
            size={56}
            strokeColor={accent.solid}
            type="circle"
            format={(value) => `${value}%`}
          />
        )}
      </div>
      <div className="mt-3 text-xs opacity-65">{footer}</div>
    </Card>
  );
}

export function OverviewKpis({
  summary,
  totals,
}: {
  summary: ModuleFeatureSummary;
  totals: TenantTotals;
}): React.JSX.Element {
  const { token } = theme.useToken();
  const employeeTotal =
    totals.activeEmployeeCount + totals.pendingEmployeeCount + totals.inactiveEmployeeCount;
  const allFeatures = summary.featureCount + summary.unassignedFeatureCount;
  const core = coreModuleCount(summary.modules, totals.activeEmployerCount);
  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        accent={{ solid: token.blue6, soft: token.blue1 }}
        icon={<BankOutlined />}
        label="Active employers"
        value={formatCount(totals.activeEmployerCount)}
        footer={`of ${formatCount(totals.employerCount)} employers on record`}
        percent={percentOf(totals.activeEmployerCount, totals.employerCount)}
      />
      <KpiCard
        accent={{ solid: token.green6, soft: token.green1 }}
        icon={<TeamOutlined />}
        label="Active employees"
        value={formatCount(totals.activeEmployeeCount)}
        footer={`${formatCount(totals.pendingEmployeeCount)} pending creation · ${formatCount(totals.inactiveEmployeeCount)} inactive`}
        percent={percentOf(totals.activeEmployeeCount, employeeTotal)}
      />
      <KpiCard
        accent={{ solid: token.purple6, soft: token.purple1 }}
        icon={<AppstoreOutlined />}
        label="Modules"
        value={formatCount(summary.moduleCount)}
        footer={`${formatCount(core)} core modules licensed by 90%+ of employers`}
      />
      <KpiCard
        accent={{ solid: token.orange6, soft: token.orange1 }}
        icon={<ThunderboltOutlined />}
        label="Features"
        value={formatCount(summary.featureCount)}
        footer={`${formatCount(summary.unassignedFeatureCount)} more screens not linked to a module`}
        percent={percentOf(summary.featureCount, allFeatures)}
      />
    </div>
  );
}
