import { Prisma } from "../../generated/prisma/client";
import { checkDatabase, type HrmsDb } from "../../shared/client";
import { asIso } from "../../shared/iso";
import {
  buildModuleFeatureSummary,
  buildTenantTotals,
  type FeatureTotalsSqlRow,
  type ModuleFeatureSqlRow,
  type ModuleFeatureSummary,
  type TenantTotals,
  type TenantTotalsSqlRow,
} from "./summary.ts";
import {
  likeContains,
  LOOKUP_LIMIT,
  pageQuery,
  searchText,
  totalCountOf,
  type PageResult,
} from "../../shared/page.ts";

export type {
  ModuleFeatureRow,
  ModuleFeatureSummary,
  TenantTotals,
} from "./summary.ts";

export type EmployerListItem = {
  employerId: number;
  employerName: string;
  isActive: string | boolean | number | null;
  licenseCount: number | null;
  employeeCount: number;
  failedAttempts: number | null;
  timeZone: string | null;
};

export type EmployerLookup = {
  employerId: number;
  employerName: string;
};

export type EmployerListPage = PageResult<EmployerListItem>;

type EmployerSqlRow = {
  EmployerId: number;
  EmployerName: string;
  IsActive: string | boolean | number | null;
  LicenseCount: string | number | null;
  EmployeeCount: number;
  FailedAttempts: number | null;
  TimeZone: string | null;
  TotalCount: number | bigint | null;
};

function employerNameFilter(q: string | null): Prisma.Sql {
  if (q == null) {
    return Prisma.empty;
  }
  const pattern = likeContains(q);
  return Prisma.sql`AND (
        Employer.EmployerName LIKE ${pattern}
        OR CONVERT(NVARCHAR(20), Employer.Employerid) LIKE ${pattern}
    )`;
}

/** Active employers first, then id. NULL and 0 stay with the inactive group. */
export function employerListOrder(): Prisma.Sql {
  return Prisma.sql`CASE WHEN Employer.IsActive = 1 THEN 0 ELSE 1 END, Employer.Employerid ASC`;
}

function mapEmployer(row: EmployerSqlRow): EmployerListItem {
  return {
    employerId: row.EmployerId,
    employerName: row.EmployerName,
    isActive: row.IsActive,
    licenseCount:
      row.LicenseCount == null || row.LicenseCount === ""
        ? null
        : Number(row.LicenseCount),
    employeeCount: Number(row.EmployeeCount),
    failedAttempts: row.FailedAttempts,
    timeZone: row.TimeZone,
  };
}

export async function listEmployers(
  db: HrmsDb,
  filters: { page?: number | null; pageSize?: number | null; q?: string | null } = {},
): Promise<EmployerListPage> {
  const paging = pageQuery(filters.page, filters.pageSize);
  const rows = await db.$queryRaw<EmployerSqlRow[]>`
    SELECT
        Employer.Employerid AS EmployerId,
        Employer.EmployerName,
        Employer.IsActive,
        Employer.LicenseCount,
        ISNULL(EmployeeCounts.EmployeeCount, 0) AS EmployeeCount,
        Employer.FailedAttempts,
        Employer.TimeZone,
        COUNT(*) OVER() AS TotalCount
    FROM dbo.TEmployerDetails AS Employer
    LEFT JOIN (
        SELECT
            Employee.Employerid AS EmployerId,
            COUNT(*) AS EmployeeCount
        FROM dbo.TEmployee AS Employee
        GROUP BY Employee.Employerid
    ) AS EmployeeCounts
        ON EmployeeCounts.EmployerId = Employer.Employerid
    WHERE 1 = 1
        ${employerNameFilter(searchText(filters.q))}
    ORDER BY ${employerListOrder()}
    OFFSET ${paging.offset} ROWS FETCH NEXT ${paging.pageSize} ROWS ONLY
  `;
  return {
    rows: rows.map(mapEmployer),
    totalCount: totalCountOf(rows[0]?.TotalCount),
    page: paging.page,
    pageSize: paging.pageSize,
  };
}

/** Shell switcher. Empty search is the first 20 employers, not the full table. */
export async function searchEmployers(
  db: HrmsDb,
  q?: string | null,
): Promise<EmployerLookup[]> {
  const rows = await db.$queryRaw<
    Array<{ EmployerId: number; EmployerName: string }>
  >`
    SELECT TOP (${Prisma.raw(String(LOOKUP_LIMIT))})
        Employer.Employerid AS EmployerId,
        Employer.EmployerName
    FROM dbo.TEmployerDetails AS Employer
    WHERE 1 = 1
        ${employerNameFilter(searchText(q))}
    ORDER BY Employer.Employerid ASC
  `;
  return rows.map((row) => ({
    employerId: row.EmployerId,
    employerName: row.EmployerName,
  }));
}

export async function getDatabaseHealth(db: HrmsDb): Promise<{
  ok: boolean;
  database?: string;
  error?: string;
  checkedAt: string;
}> {
  try {
    const health = await checkDatabase(db);
    return {
      ok: true,
      database: health.database,
      checkedAt: asIso(new Date()) ?? new Date().toISOString(),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Database check failed.",
      checkedAt: new Date().toISOString(),
    };
  }
}

/**
 * System-wide module and feature counts. A module is an active `THrmsModules` row.
 * A feature is a leaf menu of the employer-0 template (not the parent of another
 * menu) linked to a module through `TModuleMenuMapping`. One row per module.
 * Adoption follows the menu licence rule: an employer has a module when its root
 * employer has an active `TEmployerModule` row for it.
 */
export async function getModuleFeatureSummary(db: HrmsDb): Promise<ModuleFeatureSummary> {
  const rows = await db.$queryRaw<ModuleFeatureSqlRow[]>`
    SELECT
        Module.ModuleId,
        Module.ModuleName,
        Module.DisplayOrder,
        ISNULL(Features.FeatureCount, 0) AS FeatureCount,
        ISNULL(Adoption.EmployerCount, 0) AS EmployerCount
    FROM dbo.THrmsModules AS Module
    LEFT JOIN (
        SELECT
            Mapping.ModuleID AS ModuleId,
            COUNT(DISTINCT Leaf.MenuId) AS FeatureCount
        FROM dbo.TModuleMenuMapping AS Mapping
        INNER JOIN dbo.tMenuDetails AS Leaf
            ON Leaf.MenuId = Mapping.MenuId
            AND Leaf.Employerid = 0
            AND Leaf.MenuId > 1
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.TMenuHierarchy AS Child
            WHERE Child.Employerid = 0
                AND Child.ParentMenuId = Leaf.MenuId
        )
        GROUP BY Mapping.ModuleID
    ) AS Features
        ON Features.ModuleId = Module.ModuleId
    LEFT JOIN (
        SELECT
            EmployerModule.HrmsModuleID AS ModuleId,
            COUNT(DISTINCT Employer.Employerid) AS EmployerCount
        FROM dbo.TEmployerDetails AS Employer
        INNER JOIN dbo.TEmployerModule AS EmployerModule
            ON EmployerModule.EmployerId = ISNULL(Employer.RootEmployerId, Employer.Employerid)
            AND EmployerModule.IsActive = 1
        WHERE Employer.Employerid > 0
            AND Employer.IsActive = 1
        GROUP BY EmployerModule.HrmsModuleID
    ) AS Adoption
        ON Adoption.ModuleId = Module.ModuleId
    WHERE Module.IsActive = 1
  `;
  const totals = await db.$queryRaw<FeatureTotalsSqlRow[]>`
    SELECT
        COUNT(DISTINCT CASE WHEN Linked.MenuId IS NOT NULL THEN Leaf.MenuId END) AS LinkedCount,
        COUNT(DISTINCT CASE WHEN Linked.MenuId IS NULL THEN Leaf.MenuId END) AS UnassignedCount
    FROM dbo.tMenuDetails AS Leaf
    LEFT JOIN (
        SELECT DISTINCT Mapping.MenuId
        FROM dbo.TModuleMenuMapping AS Mapping
        INNER JOIN dbo.THrmsModules AS Module
            ON Module.ModuleId = Mapping.ModuleID
            AND Module.IsActive = 1
    ) AS Linked
        ON Linked.MenuId = Leaf.MenuId
    WHERE Leaf.Employerid = 0
        AND Leaf.MenuId > 1
        AND NOT EXISTS (
            SELECT 1
            FROM dbo.TMenuHierarchy AS Child
            WHERE Child.Employerid = 0
                AND Child.ParentMenuId = Leaf.MenuId
        )
  `;
  return buildModuleFeatureSummary(rows, totals[0]);
}

/** Employer and employee head counts across every tenant (template employer 0 excluded). */
export async function getTenantTotals(db: HrmsDb): Promise<TenantTotals> {
  const rows = await db.$queryRaw<TenantTotalsSqlRow[]>`
    SELECT
        Employers.EmployerCount,
        Employers.ActiveEmployerCount,
        Employees.ActiveEmployeeCount,
        Employees.PendingEmployeeCount,
        Employees.InactiveEmployeeCount
    FROM (
        SELECT
            COUNT(*) AS EmployerCount,
            SUM(CASE WHEN Employer.IsActive = 1 THEN 1 ELSE 0 END) AS ActiveEmployerCount
        FROM dbo.TEmployerDetails AS Employer
        WHERE Employer.Employerid > 0
    ) AS Employers
    CROSS JOIN (
        SELECT
            SUM(CASE WHEN Employee.IsActive = 'Y' THEN 1 ELSE 0 END) AS ActiveEmployeeCount,
            SUM(CASE WHEN Employee.IsActive = 'P' THEN 1 ELSE 0 END) AS PendingEmployeeCount,
            SUM(CASE WHEN Employee.IsActive IN ('Y', 'P') THEN 0 ELSE 1 END) AS InactiveEmployeeCount
        FROM dbo.TEmployee AS Employee
        WHERE Employee.Employerid > 0
    ) AS Employees
  `;
  return buildTenantTotals(rows[0]);
}
