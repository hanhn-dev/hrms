export type ModuleFeatureRow = {
  moduleId: number;
  moduleName: string;
  featureCount: number;
  /** Active employers whose root employer licenses the module. */
  employerCount: number;
};

export type ModuleFeatureSummary = {
  moduleCount: number;
  /** Distinct leaf menus linked to at least one module. */
  featureCount: number;
  /** Distinct leaf menus with no module link (default or unmapped). */
  unassignedFeatureCount: number;
  modules: ModuleFeatureRow[];
};

export type TenantTotals = {
  employerCount: number;
  activeEmployerCount: number;
  activeEmployeeCount: number;
  /** `TEmployee.IsActive = 'P'`: created but waiting for completion. */
  pendingEmployeeCount: number;
  inactiveEmployeeCount: number;
};

export type ModuleFeatureSqlRow = {
  ModuleId: number;
  ModuleName: string | null;
  DisplayOrder: number | null;
  FeatureCount: number | bigint | null;
  EmployerCount?: number | bigint | null;
};

export type FeatureTotalsSqlRow = {
  LinkedCount: number | bigint | null;
  UnassignedCount: number | bigint | null;
};

export type TenantTotalsSqlRow = {
  EmployerCount: number | bigint | null;
  ActiveEmployerCount: number | bigint | null;
  ActiveEmployeeCount: number | bigint | null;
  PendingEmployeeCount: number | bigint | null;
  InactiveEmployeeCount: number | bigint | null;
};

/** Modules by display order (unset last), then name. */
export function compareModuleRows(
  a: Pick<ModuleFeatureSqlRow, "DisplayOrder" | "ModuleName">,
  b: Pick<ModuleFeatureSqlRow, "DisplayOrder" | "ModuleName">,
): number {
  const left = a.DisplayOrder ?? Number.POSITIVE_INFINITY;
  const right = b.DisplayOrder ?? Number.POSITIVE_INFINITY;
  if (left !== right) {
    return left < right ? -1 : 1;
  }
  return (a.ModuleName ?? "").trim().localeCompare((b.ModuleName ?? "").trim());
}

/**
 * Totals come from the database, not from summing the rows: a menu linked to two
 * modules counts once in `featureCount` and once in each module row.
 */
export function buildModuleFeatureSummary(
  rows: readonly ModuleFeatureSqlRow[],
  totals: FeatureTotalsSqlRow | undefined,
): ModuleFeatureSummary {
  const modules = [...rows].sort(compareModuleRows).map((row) => ({
    moduleId: row.ModuleId,
    moduleName: row.ModuleName?.trim() || `Module ${row.ModuleId}`,
    featureCount: Number(row.FeatureCount ?? 0),
    employerCount: Number(row.EmployerCount ?? 0),
  }));
  return {
    moduleCount: modules.length,
    featureCount: Number(totals?.LinkedCount ?? 0),
    unassignedFeatureCount: Number(totals?.UnassignedCount ?? 0),
    modules,
  };
}

export function buildTenantTotals(row: TenantTotalsSqlRow | undefined): TenantTotals {
  return {
    employerCount: Number(row?.EmployerCount ?? 0),
    activeEmployerCount: Number(row?.ActiveEmployerCount ?? 0),
    activeEmployeeCount: Number(row?.ActiveEmployeeCount ?? 0),
    pendingEmployeeCount: Number(row?.PendingEmployeeCount ?? 0),
    inactiveEmployeeCount: Number(row?.InactiveEmployeeCount ?? 0),
  };
}
