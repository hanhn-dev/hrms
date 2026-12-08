"use client";

import { AppstoreOutlined, SearchOutlined, TableOutlined } from "@ant-design/icons";
import type { ModuleFeatureRow, ModuleFeatureSummary } from "@hrms/db";
import { Card, Empty, Input, Progress, Segmented, Tag, theme } from "antd";
import { useState } from "react";
import {
  filterModules,
  formatCount,
  percentOf,
} from "@/features/employer/picker/overview-model";
import { DataTable } from "@/shared/ui/data-table";
import { HighlightMatch } from "@/shared/ui/highlight-match";

type CatalogView = "tiles" | "table";

function ModuleTile({
  row,
  activeEmployers,
  query,
}: {
  row: ModuleFeatureRow;
  activeEmployers: number;
  query: string;
}): React.JSX.Element {
  const { token } = theme.useToken();
  const adoption = percentOf(row.employerCount, activeEmployers);
  return (
    <div
      className="flex h-full flex-col gap-3 rounded-xl p-4 transition-shadow hover:shadow-md"
      style={{
        border: `1px solid ${token.colorBorderSecondary}`,
        background: token.colorBgContainer,
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-medium" title={row.moduleName}>
            <HighlightMatch query={query} text={row.moduleName} />
          </div>
          <div className="text-xs opacity-50">
            Id <HighlightMatch query={query} text={String(row.moduleId)} />
          </div>
        </div>
        <Tag className="!m-0 shrink-0" color={row.featureCount === 0 ? "default" : "orange"}>
          {formatCount(row.featureCount)} features
        </Tag>
      </div>
      <div className="mt-auto">
        <div className="flex justify-between text-xs opacity-65">
          <span>Adoption</span>
          <span className="tabular-nums">
            {formatCount(row.employerCount)} of {formatCount(activeEmployers)}
          </span>
        </div>
        <Progress className="!m-0" percent={adoption} size="small" strokeColor={token.blue6} />
      </div>
    </div>
  );
}

export function ModuleCatalog({
  summary,
  activeEmployers,
  queryScript,
}: {
  summary: ModuleFeatureSummary;
  activeEmployers: number;
  queryScript: string;
}): React.JSX.Element {
  const [view, setView] = useState<CatalogView>("tiles");
  const [query, setQuery] = useState("");
  const visible = filterModules(summary.modules, query);
  return (
    <Card
      className="mb-6"
      title="Module catalog"
      extra={
        <Segmented<CatalogView>
          options={[
            { value: "tiles", icon: <AppstoreOutlined />, label: "Tiles" },
            { value: "table", icon: <TableOutlined />, label: "Table" },
          ]}
          value={view}
          onChange={setView}
        />
      }
    >
      {view === "tiles" ? (
        <>
          <Input
            allowClear
            aria-label="Search modules"
            className="mb-4"
            placeholder="Search modules"
            prefix={<SearchOutlined />}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
          {visible.length === 0 ? (
            <Empty description="No modules match this search." />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((row) => (
                <ModuleTile
                  key={row.moduleId}
                  activeEmployers={activeEmployers}
                  query={query}
                  row={row}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <DataTable
          queryScript={queryScript}
          rowKey="moduleId"
          dataSource={summary.modules}
          size="small"
          pagination={false}
          scroll={{ x: "max-content", y: 420 }}
          locale={{ emptyText: "No active modules found." }}
          columns={[
            { title: "Module", dataIndex: "moduleName", ellipsis: true },
            { title: "Id", dataIndex: "moduleId", width: 80 },
            {
              title: "Features",
              dataIndex: "featureCount",
              width: 110,
              sorter: (a: ModuleFeatureRow, b: ModuleFeatureRow) => a.featureCount - b.featureCount,
            },
            {
              title: "Employers",
              dataIndex: "employerCount",
              width: 120,
              sorter: (a: ModuleFeatureRow, b: ModuleFeatureRow) =>
                a.employerCount - b.employerCount,
            },
            {
              title: "Adoption",
              key: "adoption",
              width: 180,
              render: (_: unknown, row: ModuleFeatureRow) => (
                <Progress
                  className="!m-0"
                  percent={percentOf(row.employerCount, activeEmployers)}
                  size="small"
                />
              ),
            },
          ]}
        />
      )}
    </Card>
  );
}
