"use client";

import { useRouter } from "next/navigation";
import { featureDeskHref } from "@/features/employer/feature-desk/catalog";
import { DataTable } from "@/shared/ui";

export type FeatureTableRow = Record<string, string | number | boolean | null> & {
  featureRowKey: string;
};

export function FeatureDeskTable({
  employerId,
  slug,
  employee,
  table,
  page,
  pageSize,
  q,
  total,
  columns,
  rows,
  queryScript,
}: {
  employerId: number;
  slug: string;
  employee: string | null;
  table: string | null;
  page: number;
  pageSize: number;
  q: string | null;
  total: number;
  columns: string[];
  rows: FeatureTableRow[];
  queryScript: string;
}): React.JSX.Element {
  const router = useRouter();
  const href = (next: { page?: number; pageSize?: number; q?: string | null }) =>
    featureDeskHref(employerId, slug, {
      employee,
      table,
      page: next.page,
      pageSize: next.pageSize ?? pageSize,
      q: next.q === undefined ? q : next.q,
    });

  return (
    <DataTable
      queryScript={queryScript}
      rowKey="featureRowKey"
      dataSource={rows}
      size="small"
      scroll={{ x: "max-content" }}
      searchQuery={q ?? ""}
      onSearch={(next) => {
        router.push(href({ page: 1, q: next || null }));
      }}
      pagination={{
        current: page,
        pageSize,
        total,
        showSizeChanger: true,
        showTotal: (count: number) => `${count} rows`,
        onChange: (next, nextSize) => {
          router.push(href({ page: next, pageSize: nextSize, q }));
        },
      }}
      columns={columns.map((column) => ({
        title: column,
        dataIndex: column,
        render: (value: string | number | boolean | null) =>
          value == null || value === "" ? "—" : String(value),
      }))}
    />
  );
}
