import { readListPage, readListPageSize, readListSearch } from "@/shared/list-query";
import { isSimpleIdentifier } from "@/features/employer/feature-desk/parse-guide";

export type FeatureDeskSearchParams = {
  employee?: string;
  table?: string;
  page?: string;
  pageSize?: string;
  q?: string;
};

export type FeatureDeskState = {
  employee: string | null;
  table: string | null;
  page: number;
  pageSize: number;
  q: string | null;
};

export function parseFeatureDeskState(
  input: FeatureDeskSearchParams,
  tables: readonly string[],
): FeatureDeskState {
  const employeeRaw = input.employee?.trim() ?? "";
  const employee = employeeRaw === "" ? null : employeeRaw.slice(0, 50);
  const requested = input.table?.trim() ?? "";
  const matched = tables.find(
    (table) => table.toLowerCase() === requested.toLowerCase(),
  );
  const table =
    matched && isSimpleIdentifier(matched) ? matched : (tables[0] ?? null);
  return {
    employee,
    table,
    page: readListPage(input.page),
    pageSize: readListPageSize(input.pageSize),
    q: readListSearch(input.q),
  };
}

export function parseFeatureEmployerId(value: string): number {
  if (value === "0") {
    return 0;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer, received ${value}.`);
  }
  return parsed;
}
