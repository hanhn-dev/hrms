import { captureQueryScript } from "@hrms/db";
import { Alert, Tag } from "antd";
import Link from "next/link";
import { featureDeskHref } from "@/features/employer/feature-desk/catalog";
import { FeatureDeskTable } from "@/features/employer/feature-desk/feature-table";
import { readFeatureTable } from "@/features/employer/feature-desk/queries";
import { formatDate } from "@/shared/format-date";
import { Text } from "@/shared/ui";

function displayCell(
  value: string | number | boolean | null,
): string | number | boolean | null {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) {
    return formatDate(value);
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  return value;
}

export async function FeatureTableSlot({
  employerId,
  slug,
  employee,
  table,
  tables,
  page,
  pageSize,
  q,
}: {
  employerId: number;
  slug: string;
  employee: string | null;
  table: string | null;
  tables: string[];
  page: number;
  pageSize: number;
  q: string | null;
}): Promise<React.JSX.Element> {
  if (tables.length === 0 || table == null) {
    return (
      <Text>
        This guide names no tables. Use the known gaps, procedures, Logs,
        Inspector, and Incident Trace to continue.
      </Text>
    );
  }

  const loaded = await captureQueryScript(() =>
    readFeatureTable({
      employerId,
      table,
      employmentNumber: employee,
      page,
      pageSize,
      search: q,
    }),
  );
  const result = loaded.result;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {tables.map((name) => {
          const selected = name.toLowerCase() === table.toLowerCase();
          return (
            <Link
              key={name}
              className={
                selected
                  ? "rounded border border-slate-400 bg-slate-100 px-2 py-1 text-sm no-underline"
                  : "rounded border border-slate-200 px-2 py-1 text-sm no-underline"
              }
              href={featureDeskHref(employerId, slug, {
                employee,
                table: name,
                page: 1,
                pageSize,
                q,
              })}
            >
              {name}
            </Link>
          );
        })}
      </div>

      {!result.found ? (
        <Alert
          showIcon
          type="warning"
          title={result.message ?? `${table} was not found in this database.`}
        />
      ) : null}

      {result.employeeMissing ? (
        <Alert showIcon type="warning" title={result.message ?? "Employee was not found."} />
      ) : null}

      {result.found && result.message && !result.employeeMissing ? (
        <Alert showIcon type="warning" title={result.message} />
      ) : null}

      {result.found ? (
        <div className="flex flex-col gap-1">
          <Text type="secondary">
            {result.schema}.{result.name}
            {result.kind ? ` · ${result.kind}` : ""}
            {result.employerFiltered ? " · filtered by employer" : ""}
            {result.employeeFiltered ? " · filtered by employee" : ""}
          </Text>
          {result.sharedMaster ? (
            <Text type="secondary">
              Shared master: this table has neither an employer column nor an
              employee column. The newest page is shown.
            </Text>
          ) : null}
          {employee && result.found && !result.hasEmployeeColumn ? (
            <Text type="secondary">
              This table has no employee column, so the employment number does
              not filter these rows.
            </Text>
          ) : null}
          {result.hiddenSecretCount > 0 ? (
            <Text type="secondary">
              {result.hiddenSecretCount} secret{" "}
              {result.hiddenSecretCount === 1 ? "column is" : "columns are"}{" "}
              hidden.
            </Text>
          ) : null}
          {result.mayContainEncrypted ? (
            <Text type="secondary">
              Rows may contain encrypted values. Encryption keys are not opened
              here.
            </Text>
          ) : null}
        </div>
      ) : null}

      {result.statusCounts.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <Text type="secondary">
            {result.statusColumn} counts
          </Text>
          {result.statusCounts.map((item) => (
            <Tag key={`${item.value}-${item.count}`}>
              {item.value}: {item.count}
            </Tag>
          ))}
        </div>
      ) : null}

      {result.found && !result.employeeMissing ? (
        <FeatureDeskTable
          columns={result.columns}
          employee={employee}
          employerId={employerId}
          page={result.page}
          pageSize={result.pageSize}
          q={q}
          queryScript={loaded.script}
          rows={result.rows.map((row, index) => {
            const display: Record<string, string | number | boolean | null> = {};
            for (const column of result.columns) {
              display[column] = displayCell(row[column] ?? null);
            }
            return {
              ...display,
              featureRowKey: `${result.name}-${result.page}-${index}`,
            };
          })}
          slug={slug}
          table={table}
          total={result.totalCount}
        />
      ) : null}
    </div>
  );
}
