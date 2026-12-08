"use client";

import type { ModuleFeatureSummary, TenantTotals } from "@hrms/db";
import { Card, Progress, theme } from "antd";
import {
  formatCount,
  percentOf,
  rankModules,
} from "@/features/employer/picker/overview-model";

const TOP_MODULES = 8;

function RankedRow({
  rank,
  name,
  value,
  percent,
  color,
}: {
  rank: number;
  name: string;
  value: string;
  percent: number;
  color: string;
}): React.JSX.Element {
  return (
    <li className="flex items-center gap-3">
      <span className="w-5 shrink-0 text-right text-xs tabular-nums opacity-50">{rank}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="truncate" title={name}>
            {name}
          </span>
          <span className="shrink-0 font-medium tabular-nums">{value}</span>
        </div>
        <Progress
          className="!m-0"
          percent={percent}
          showInfo={false}
          size="small"
          strokeColor={color}
        />
      </div>
    </li>
  );
}

export function OverviewInsights({
  summary,
  totals,
}: {
  summary: ModuleFeatureSummary;
  totals: TenantTotals;
}): React.JSX.Element {
  const { token } = theme.useToken();
  const byFeatures = rankModules(summary.modules, "featureCount", TOP_MODULES);
  const byAdoption = rankModules(summary.modules, "employerCount", TOP_MODULES);
  const maxFeatures = byFeatures[0]?.featureCount ?? 0;
  const employeeTotal =
    totals.activeEmployeeCount + totals.pendingEmployeeCount + totals.inactiveEmployeeCount;
  const employeeStatus = [
    {
      status: "Active",
      hint: "IsActive = Y",
      count: totals.activeEmployeeCount,
      color: token.green6,
    },
    {
      status: "Pending creation",
      hint: "IsActive = P",
      count: totals.pendingEmployeeCount,
      color: token.gold6,
    },
    {
      status: "Inactive",
      hint: "IsActive = N or other",
      count: totals.inactiveEmployeeCount,
      color: token.colorTextQuaternary,
    },
  ];
  return (
    <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card title="Features by module" extra={<span className="text-xs opacity-60">Top {TOP_MODULES}</span>}>
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {byFeatures.map((row, index) => (
            <RankedRow
              key={row.moduleId}
              color={token.orange6}
              name={row.moduleName}
              percent={percentOf(row.featureCount, maxFeatures)}
              rank={index + 1}
              value={formatCount(row.featureCount)}
            />
          ))}
        </ol>
      </Card>
      <Card
        title="Module adoption"
        extra={<span className="text-xs opacity-60">% of active employers</span>}
      >
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {byAdoption.map((row, index) => (
            <RankedRow
              key={row.moduleId}
              color={token.blue6}
              name={row.moduleName}
              percent={percentOf(row.employerCount, totals.activeEmployerCount)}
              rank={index + 1}
              value={`${percentOf(row.employerCount, totals.activeEmployerCount)}%`}
            />
          ))}
        </ol>
      </Card>
      <Card title="Employee status">
        <div className="text-sm opacity-65">Employee records</div>
        <div className="mb-4 text-3xl font-semibold tabular-nums">{formatCount(employeeTotal)}</div>
        <div
          aria-label="Employee status split"
          className="mb-6 flex h-3 w-full overflow-hidden rounded-full"
          role="img"
          style={{ background: token.colorFillSecondary }}
        >
          {employeeStatus.map((item) => (
            <div
              key={item.status}
              style={{
                background: item.color,
                width: `${(item.count / Math.max(1, employeeTotal)) * 100}%`,
              }}
              title={`${item.status}: ${formatCount(item.count)}`}
            />
          ))}
        </div>
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {employeeStatus.map((item) => (
            <li key={item.status} className="flex items-center gap-3">
              <span className="size-3 shrink-0 rounded-full" style={{ background: item.color }} />
              <div className="min-w-0 flex-1">
                <div className="text-sm">{item.status}</div>
                <div className="text-xs opacity-60">{item.hint}</div>
              </div>
              <div className="text-right">
                <div className="font-medium tabular-nums">{formatCount(item.count)}</div>
                <div className="text-xs tabular-nums opacity-60">
                  {percentOf(item.count, employeeTotal)}%
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
