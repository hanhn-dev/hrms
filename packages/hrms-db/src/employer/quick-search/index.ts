import { Prisma } from "../../generated/prisma/client";
import type { HrmsDb } from "../../shared/client";
import { likeContains, searchText } from "../../shared/page.ts";
import {
  containsMatch,
  fuzzyMatch,
  mergeFuzzyHits,
  needsFuzzy,
} from "./fuzzy.ts";

const FUZZY_TOP = Prisma.raw("40");

/** Hits returned for one Console quick-search kind. */
export const QUICK_SEARCH_LIMIT = 8;

export type QuickSearchEmployerHit = {
  employerId: number;
  employerName: string;
};

export type QuickSearchEmployeeHit = {
  employeeId: number;
  employerId: number;
  employerName: string;
  employmentNumber: string;
  fullName: string;
  workEmail: string | null;
  employeeStatus: string | null;
};

export type QuickSearchRoleHit = {
  roleId: number;
  roleName: string;
  roleType: string | null;
  employerId: number;
  employerName: string;
  isDefault: boolean;
};

export type QuickSearchWorkflowHit = {
  workflowId: number;
  workflowName: string;
  employerId: number;
  employerName: string;
  moduleName: string | null;
};

export type QuickSearchWorkflowGroupHit = {
  roleId: number;
  roleName: string;
  employerId: number;
  employerName: string;
  isDefault: boolean;
};

export type QuickSearchWorkflowPageHit = {
  modulePageName: string;
  moduleName: string | null;
  employerId: number;
  employerName: string;
};

export type QuickSearchFieldHit = {
  fieldId: number;
  fieldName: string;
  displayText: string | null;
  section: string;
  employerId: number;
  employerName: string;
};

export type QuickSearchFieldSectionHit = {
  section: string;
  employerId: number;
  employerName: string;
};

export type QuickSearchUploadHit = {
  uploadId: number;
  employerId: number;
  employerName: string;
  status: string | null;
  uploadType: string | null;
  createdByName: string | null;
};

export type QuickSearchChangeRequestHit = {
  changeRequestId: number;
  employerId: number;
  employerName: string;
  employmentNumber: string | null;
  employeeName: string;
  pageName: string | null;
};

export type QuickSearchSeparationHit = {
  kind: "resignation" | "termination";
  caseId: number;
  employerId: number;
  employerName: string;
  employmentNumber: string;
  employeeName: string;
  approveStatus: string | null;
};

export type ConsoleQuickSearchRecords = {
  employers: QuickSearchEmployerHit[];
  employees: QuickSearchEmployeeHit[];
  roles: QuickSearchRoleHit[];
  workflows: QuickSearchWorkflowHit[];
  workflowGroups: QuickSearchWorkflowGroupHit[];
  workflowPages: QuickSearchWorkflowPageHit[];
  fields: QuickSearchFieldHit[];
  fieldSections: QuickSearchFieldSectionHit[];
  uploads: QuickSearchUploadHit[];
  changeRequests: QuickSearchChangeRequestHit[];
  separations: QuickSearchSeparationHit[];
};

const TOP = Prisma.raw(String(QUICK_SEARCH_LIMIT));
const SECTION_DISPLAY = Prisma.sql`CASE WHEN LTRIM(RTRIM(ISNULL(Section.Section, N''))) = N'' THEN N'Unsectioned' ELSE LTRIM(RTRIM(Section.Section)) END`;

export function emptyConsoleSearch(): ConsoleQuickSearchRecords {
  return {
    employers: [],
    employees: [],
    roles: [],
    workflows: [],
    workflowGroups: [],
    workflowPages: [],
    fields: [],
    fieldSections: [],
    uploads: [],
    changeRequests: [],
    separations: [],
  };
}

function likePrefix(value: string): string {
  return `${value.replace(/[[%_\]]/g, "[$&]")}%`;
}

function contextEmployerId(value: number | null | undefined): number | null {
  if (value == null || !Number.isInteger(value) || value < 0) {
    return null;
  }
  return value;
}

function preferEmployer(column: Prisma.Sql, employerId: number | null): Prisma.Sql {
  if (employerId == null) {
    return Prisma.empty;
  }
  return Prisma.sql`CASE WHEN ${column} = ${employerId} THEN 0 ELSE 1 END,`;
}

function employerLabel(employerId: number, name: string | null | undefined): string {
  const trimmed = name?.trim() ?? "";
  if (trimmed !== "") {
    return trimmed;
  }
  return employerId === 0 ? "Template" : `Employer ${employerId}`;
}

function asDefault(value: boolean | number | string | null | undefined): boolean {
  return value === true || value === 1 || value === "1" || value === "Y";
}

async function settled<T>(run: () => Promise<T[]>): Promise<T[]> {
  try {
    return await run();
  } catch {
    return [];
  }
}

async function searchEmployerHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchEmployerHit[]> {
  const prefix = likePrefix(q);
  const employerName = Prisma.sql`Employer.EmployerName`;
  const employerIdText = Prisma.sql`CONVERT(NVARCHAR(20), Employer.Employerid)`;
  const match = fuzzy
    ? fuzzyMatch([employerName], q)
    : containsMatch([employerName, employerIdText], q);
  const rows = await db.$queryRaw<Array<{ EmployerId: number; EmployerName: string | null }>>`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        Employer.Employerid AS EmployerId,
        Employer.EmployerName
    FROM dbo.TEmployerDetails AS Employer
    WHERE Employer.Employerid >= 0
        AND ${match}
    ORDER BY
        ${preferEmployer(Prisma.sql`Employer.Employerid`, employerId)}
        CASE
            WHEN Employer.EmployerName = ${q} OR CONVERT(NVARCHAR(20), Employer.Employerid) = ${q} THEN 0
            WHEN Employer.EmployerName LIKE ${prefix} OR CONVERT(NVARCHAR(20), Employer.Employerid) LIKE ${prefix} THEN 1
            ELSE 2
        END,
        Employer.Employerid ASC
  `;
  const hits = rows.map((row) => ({
    employerId: row.EmployerId,
    employerName: employerLabel(row.EmployerId, row.EmployerName),
  }));
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchEmployerHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => String(row.employerId),
    (row) => row.employerName,
    QUICK_SEARCH_LIMIT,
  );
}

async function searchEmployeeHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchEmployeeHit[]> {
  const prefix = likePrefix(q);
  const employmentNumber = Prisma.sql`EmployeeInfo.EmploymentNumber`;
  const firstName = Prisma.sql`Employee.FName`;
  const middleName = Prisma.sql`Employee.MiddleName`;
  const lastName = Prisma.sql`Employee.LName`;
  const workEmail = Prisma.sql`Employee.EmailID`;
  const fullName = Prisma.sql`LTRIM(RTRIM(CONCAT_WS(' ', Employee.FName, Employee.MiddleName, Employee.LName)))`;
  const employeeIdText = Prisma.sql`CONVERT(NVARCHAR(20), Employee.EmployeeId)`;
  const employeeContains = [
    employmentNumber,
    firstName,
    middleName,
    lastName,
    workEmail,
    fullName,
    employeeIdText,
  ];
  const rows = await db.$queryRaw<
    Array<{
      EmployeeId: number;
      EmployerId: number;
      EmployerName: string | null;
      EmploymentNumber: string | null;
      FullName: string | null;
      WorkEmail: string | null;
      EmployeeStatus: string | null;
    }>
  >`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        Employee.EmployeeId,
        Employee.Employerid AS EmployerId,
        Employer.EmployerName,
        EmployeeInfo.EmploymentNumber,
        LTRIM(RTRIM(CONCAT_WS(' ', Employee.FName, Employee.MiddleName, Employee.LName))) AS FullName,
        Employee.EmailID AS WorkEmail,
        CASE
            WHEN Employee.IsActive = 'Y' THEN 'Active'
            WHEN Employee.IsActive = 'P' THEN 'Pending'
            ELSE 'Inactive'
        END AS EmployeeStatus
    FROM dbo.TEmployee AS Employee
    INNER JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = Employee.EmployeeId
    LEFT JOIN dbo.TEmployerDetails AS Employer
        ON Employer.Employerid = Employee.Employerid
    WHERE Employee.Employerid > 0
        AND EmployeeInfo.EmploymentNumber IS NOT NULL
        AND LTRIM(RTRIM(EmployeeInfo.EmploymentNumber)) <> ''
        AND ${
          fuzzy
            ? fuzzyMatch([employmentNumber, firstName, middleName, lastName, fullName], q)
            : containsMatch(employeeContains, q)
        }
    ORDER BY
        ${preferEmployer(Prisma.sql`Employee.Employerid`, employerId)}
        CASE
            WHEN EmployeeInfo.EmploymentNumber = ${q} THEN 0
            WHEN EmployeeInfo.EmploymentNumber LIKE ${prefix} THEN 1
            ELSE 2
        END,
        Employee.EmployeeId ASC
  `;
  const hits = rows.flatMap((row) => {
    const employmentNumber = row.EmploymentNumber?.trim() ?? "";
    if (employmentNumber === "") {
      return [];
    }
    return [
      {
        employeeId: row.EmployeeId,
        employerId: row.EmployerId,
        employerName: employerLabel(row.EmployerId, row.EmployerName),
        employmentNumber,
        fullName: row.FullName?.trim() || employmentNumber,
        workEmail: row.WorkEmail,
        employeeStatus: row.EmployeeStatus,
      },
    ];
  });
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchEmployeeHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => `${row.employerId}:${row.employeeId}`,
    (row) => `${row.fullName} ${row.employmentNumber}`,
    QUICK_SEARCH_LIMIT,
  );
}

async function searchRoleHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchRoleHit[]> {
  const prefix = likePrefix(q);
  const roleName = Prisma.sql`Roles.RoleName`;
  const roleType = Prisma.sql`Roles.RoleType`;
  const roleIdText = Prisma.sql`CONVERT(NVARCHAR(20), Roles.RoleID)`;
  const rows = await db.$queryRaw<
    Array<{
      RoleID: number;
      RoleName: string | null;
      RoleType: string | null;
      Employerid: number | null;
      IsDefault: boolean | number | null;
      EmployerName: string | null;
    }>
  >`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        Roles.RoleID,
        Roles.RoleName,
        Roles.RoleType,
        Roles.Employerid,
        Roles.IsDefault,
        Employer.EmployerName
    FROM dbo.TRoles AS Roles
    LEFT JOIN dbo.TEmployerDetails AS Employer
        ON Employer.Employerid = Roles.Employerid
    WHERE (
            Roles.Employerid > 0
            OR Roles.IsDefault = 1
            OR Roles.Employerid = 0
        )
        AND ${fuzzy ? fuzzyMatch([roleName], q) : containsMatch([roleName, roleType, roleIdText], q)}
    ORDER BY
        ${preferEmployer(Prisma.sql`Roles.Employerid`, employerId)}
        CASE
            WHEN Roles.RoleName = ${q} THEN 0
            WHEN Roles.RoleName LIKE ${prefix} THEN 1
            ELSE 2
        END,
        Roles.RoleName,
        Roles.RoleID
  `;
  const hits = rows.flatMap((row) => {
    const roleName = row.RoleName?.trim() ?? "";
    if (roleName === "" || row.RoleID <= 0) {
      return [];
    }
    const isDefault = asDefault(row.IsDefault) || row.Employerid == null || row.Employerid === 0;
    const linkEmployerId = isDefault
      ? (employerId ?? 0)
      : (row.Employerid ?? employerId ?? 0);
    return [
      {
        roleId: row.RoleID,
        roleName,
        roleType: row.RoleType,
        employerId: linkEmployerId,
        employerName: isDefault
          ? employerLabel(linkEmployerId, linkEmployerId === row.Employerid ? row.EmployerName : null)
          : employerLabel(linkEmployerId, row.EmployerName),
        isDefault,
      },
    ];
  });
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchRoleHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => `${row.employerId}:${row.roleId}`,
    (row) => row.roleName,
    QUICK_SEARCH_LIMIT,
  );
}

async function searchWorkflowHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchWorkflowHit[]> {
  const prefix = likePrefix(q);
  const pageName = Prisma.sql`Page.ModulePageName`;
  const pages = await db.$queryRaw<Array<{ ModulePageId: number }>>`
    SELECT TOP (50) Page.ModulePageId
    FROM dbo.TModulePages AS Page
    WHERE ${fuzzy ? fuzzyMatch([pageName], q) : containsMatch([pageName], q)}
    ORDER BY Page.ModulePageId
  `;
  const pageIds = pages
    .map((row) => row.ModulePageId)
    .filter((id) => Number.isInteger(id) && id > 0);
  const mappedFilter =
    pageIds.length === 0
      ? Prisma.empty
      : Prisma.sql`OR EXISTS (
            SELECT 1
            FROM STRING_SPLIT(Workflow.MappedPages, ',') AS SplitPages
            WHERE TRY_CAST(LTRIM(RTRIM(SplitPages.value)) AS INT) IN (${Prisma.join(pageIds)})
        )`;
  const workflowName = Prisma.sql`Workflow.WorkflowName`;
  const workflowDescription = Prisma.sql`Workflow.WorkflowDescription`;
  const moduleName = Prisma.sql`Module.ModuleName`;
  const workflowIdText = Prisma.sql`CONVERT(NVARCHAR(20), Workflow.WorkflowId)`;
  const workflowContains = [workflowName, workflowDescription, moduleName, workflowIdText];
  const rows = await db.$queryRaw<
    Array<{
      WorkflowId: number;
      WorkflowName: string | null;
      Employerid: number;
      EmployerName: string | null;
      ModuleName: string | null;
    }>
  >`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        Workflow.WorkflowId,
        Workflow.WorkflowName,
        Workflow.Employerid,
        Employer.EmployerName,
        Module.ModuleName
    FROM dbo.TWorkflowManagement AS Workflow
    LEFT JOIN dbo.TEmployerDetails AS Employer
        ON Employer.Employerid = Workflow.Employerid
    LEFT JOIN dbo.THrmsModules AS Module
        ON Module.ModuleId = Workflow.ModuleId
    WHERE ISNULL(Workflow.IsDelete, 0) = 0
        AND Workflow.Employerid >= 0
        AND (
            ${fuzzy ? fuzzyMatch([workflowName, moduleName], q) : containsMatch(workflowContains, q)}
            ${mappedFilter}
        )
    ORDER BY
        ${preferEmployer(Prisma.sql`Workflow.Employerid`, employerId)}
        CASE
            WHEN Workflow.WorkflowName = ${q} THEN 0
            WHEN Workflow.WorkflowName LIKE ${prefix} THEN 1
            ELSE 2
        END,
        Workflow.WorkflowName,
        Workflow.WorkflowId
  `;
  const hits = rows.flatMap((row) => {
    const workflowName = row.WorkflowName?.trim() ?? "";
    if (workflowName === "" || row.WorkflowId <= 0) {
      return [];
    }
    return [
      {
        workflowId: row.WorkflowId,
        workflowName,
        employerId: row.Employerid,
        employerName: employerLabel(row.Employerid, row.EmployerName),
        moduleName: row.ModuleName,
      },
    ];
  });
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchWorkflowHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => `${row.employerId}:${row.workflowId}`,
    (row) => `${row.workflowName} ${row.moduleName ?? ""}`,
    QUICK_SEARCH_LIMIT,
  );
}

async function searchWorkflowGroupHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchWorkflowGroupHit[]> {
  const pattern = likeContains(q);
  const prefix = likePrefix(q);
  const memberRoles = await db.$queryRaw<Array<{ Roleid: number }>>`
    SELECT DISTINCT Mapping.Roleid
    FROM dbo.tRoleEmployeeMapping AS Mapping
    INNER JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = Mapping.Employeeid
    WHERE EmployeeInfo.EmploymentNumber LIKE ${pattern}
  `;
  const memberRoleIds = memberRoles
    .map((row) => row.Roleid)
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 200);
  const memberFilter =
    memberRoleIds.length === 0
      ? Prisma.empty
      : Prisma.sql`OR RoleGroup.RoleId IN (${Prisma.join(memberRoleIds)})`;
  const rows = await db.$queryRaw<
    Array<{
      RoleId: number;
      RoleName: string | null;
      Employerid: number | null;
      IsDefault: string | boolean | number | null;
      EmployerName: string | null;
    }>
  >`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        RoleGroup.RoleId,
        RoleGroup.RoleName,
        RoleGroup.Employerid,
        RoleGroup.IsDefault,
        Employer.EmployerName
    FROM dbo.TRoleManagement AS RoleGroup
    LEFT JOIN dbo.TEmployerDetails AS Employer
        ON Employer.Employerid = RoleGroup.Employerid
    WHERE ISNULL(RoleGroup.IsDelete, 0) = 0
        AND (
            RoleGroup.Employerid > 0
            OR (RoleGroup.Employerid = 0 AND RoleGroup.IsDefault = 'Y')
        )
        AND (
            ${
              fuzzy
                ? fuzzyMatch([Prisma.sql`RoleGroup.RoleName`, Prisma.sql`RoleGroup.RoleDescription`], q)
                : containsMatch([Prisma.sql`RoleGroup.RoleName`, Prisma.sql`RoleGroup.RoleDescription`], q)
            }
            ${fuzzy ? Prisma.empty : memberFilter}
        )
    ORDER BY
        ${preferEmployer(Prisma.sql`RoleGroup.Employerid`, employerId)}
        CASE
            WHEN RoleGroup.RoleName = ${q} THEN 0
            WHEN RoleGroup.RoleName LIKE ${prefix} THEN 1
            ELSE 2
        END,
        RoleGroup.RoleName,
        RoleGroup.RoleId
  `;
  const hits = rows.flatMap((row) => {
    const roleName = row.RoleName?.trim() ?? "";
    if (roleName === "" || row.RoleId <= 0) {
      return [];
    }
    const isDefault = asDefault(row.IsDefault) || row.Employerid == null || row.Employerid === 0;
    const linkEmployerId = isDefault ? (employerId ?? 0) : (row.Employerid ?? employerId ?? 0);
    return [
      {
        roleId: row.RoleId,
        roleName,
        employerId: linkEmployerId,
        employerName: isDefault
          ? employerLabel(linkEmployerId, null)
          : employerLabel(linkEmployerId, row.EmployerName),
        isDefault,
      },
    ];
  });
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchWorkflowGroupHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => `${row.employerId}:${row.roleId}`,
    (row) => row.roleName,
    QUICK_SEARCH_LIMIT,
  );
}

async function searchWorkflowPageHits(
  db: HrmsDb,
  q: string,
  employerId: number,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchWorkflowPageHit[]> {
  const workflowPageName = Prisma.sql`Page.ModulePageName`;
  const mappedAppPage = Prisma.sql`Page.MappedAppPage`;
  const pageDescription = Prisma.sql`Page.PageDescription`;
  const pageModuleName = Prisma.sql`Module.ModuleName`;
  const pageContains = [workflowPageName, mappedAppPage, pageDescription, pageModuleName];
  const rows = await db.$queryRaw<
    Array<{
      ModulePageName: string | null;
      ModuleName: string | null;
      EmployerName: string | null;
    }>
  >`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        Pages.ModulePageName,
        Pages.ModuleName,
        Pages.EmployerName
    FROM (
        SELECT DISTINCT
            Page.ModulePageName,
            Module.ModuleName,
            Employer.EmployerName
        FROM dbo.TModulePages AS Page
        INNER JOIN dbo.THrmsModules AS Module
            ON Module.ModuleId = Page.PageModuleId
        INNER JOIN dbo.TEmployerDetails AS Employer
            ON Employer.Employerid = ${employerId}
        WHERE Page.IsEnable = 'Y'
            AND ISNULL(Page.IsWorkflowAvailable, 0) = 1
            AND Module.IsActive = 1
            AND EXISTS (
                SELECT 1
                FROM dbo.TEmployerModule AS EmployerModule
                WHERE EmployerModule.HrmsModuleID = Module.ModuleId
                    AND EmployerModule.IsActive = 1
                    AND EmployerModule.EmployerId = ISNULL(Employer.RootEmployerId, ${employerId})
            )
            AND ${
              fuzzy
                ? fuzzyMatch([workflowPageName, pageModuleName], q)
                : containsMatch(pageContains, q)
            }
    ) AS Pages
    ORDER BY Pages.ModuleName, Pages.ModulePageName
  `;
  const hits = rows.flatMap((row) => {
    const modulePageName = row.ModulePageName?.trim() ?? "";
    if (modulePageName === "") {
      return [];
    }
    return [
      {
        modulePageName,
        moduleName: row.ModuleName,
        employerId,
        employerName: employerLabel(employerId, row.EmployerName),
      },
    ];
  });
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchWorkflowPageHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => `${row.employerId}:${row.modulePageName}`,
    (row) => `${row.modulePageName} ${row.moduleName ?? ""}`,
    QUICK_SEARCH_LIMIT,
  );
}

async function searchFieldHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchFieldHit[]> {
  const prefix = likePrefix(q);
  const fieldName = Prisma.sql`Fields.FieldName`;
  const displayText = Prisma.sql`Fields.DisplayText`;
  const fieldEntity = Prisma.sql`Fields.FieldEntity`;
  const fieldContains = [fieldName, displayText, fieldEntity, SECTION_DISPLAY];
  const rows = await db.$queryRaw<
    Array<{
      FieldID: number;
      FieldName: string | null;
      DisplayText: string | null;
      Section: string | null;
      EmployerId: number | null;
      EmployerName: string | null;
    }>
  >`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        Fields.FieldID,
        Fields.FieldName,
        Fields.DisplayText,
        ${SECTION_DISPLAY} AS Section,
        Fields.EmployerId,
        Employer.EmployerName
    FROM dbo.TEmployeeDetail_Fields AS Fields
    LEFT JOIN dbo.TEmployeeDetail_Section AS Section
        ON Section.SectionID = Fields.SectionID
    LEFT JOIN dbo.TEmployerDetails AS Employer
        ON Employer.Employerid = Fields.EmployerId
    WHERE ISNULL(Fields.IsDeleted, 0) = 0
        AND Fields.EmployerId >= 0
        AND ${
          fuzzy
            ? fuzzyMatch([fieldName, displayText, SECTION_DISPLAY], q)
            : containsMatch(fieldContains, q)
        }
    ORDER BY
        ${preferEmployer(Prisma.sql`Fields.EmployerId`, employerId)}
        CASE
            WHEN Fields.FieldName = ${q} OR Fields.DisplayText = ${q} THEN 0
            WHEN Fields.FieldName LIKE ${prefix} OR Fields.DisplayText LIKE ${prefix} THEN 1
            ELSE 2
        END,
        Fields.FieldName,
        Fields.FieldID
  `;
  const hits = rows.flatMap((row) => {
    const fieldName = row.FieldName?.trim() || row.DisplayText?.trim() || "";
    const section = row.Section?.trim() || "Unsectioned";
    if (fieldName === "" || row.EmployerId == null || row.FieldID <= 0) {
      return [];
    }
    return [
      {
        fieldId: row.FieldID,
        fieldName,
        displayText: row.DisplayText,
        section,
        employerId: row.EmployerId,
        employerName: employerLabel(row.EmployerId, row.EmployerName),
      },
    ];
  });
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchFieldHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => `${row.employerId}:${row.fieldId}`,
    (row) => `${row.fieldName} ${row.displayText ?? ""} ${row.section}`,
    QUICK_SEARCH_LIMIT,
  );
}

async function searchFieldSectionHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchFieldSectionHit[]> {
  const rows = await db.$queryRaw<
    Array<{
      Section: string | null;
      EmployerId: number | null;
      EmployerName: string | null;
    }>
  >`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        Sections.Section,
        Sections.EmployerId,
        Sections.EmployerName
    FROM (
        SELECT
            ${SECTION_DISPLAY} AS Section,
            Fields.EmployerId,
            Employer.EmployerName
        FROM dbo.TEmployeeDetail_Fields AS Fields
        LEFT JOIN dbo.TEmployeeDetail_Section AS Section
            ON Section.SectionID = Fields.SectionID
        LEFT JOIN dbo.TEmployerDetails AS Employer
            ON Employer.Employerid = Fields.EmployerId
        WHERE ISNULL(Fields.IsDeleted, 0) = 0
            AND Fields.EmployerId >= 0
            AND ${fuzzy ? fuzzyMatch([SECTION_DISPLAY], q) : containsMatch([SECTION_DISPLAY], q)}
        GROUP BY ${SECTION_DISPLAY}, Fields.EmployerId, Employer.EmployerName
    ) AS Sections
    ORDER BY
        ${preferEmployer(Prisma.sql`Sections.EmployerId`, employerId)}
        Sections.Section,
        Sections.EmployerId
  `;
  const hits = rows.flatMap((row) => {
    const section = row.Section?.trim() ?? "";
    if (section === "" || row.EmployerId == null) {
      return [];
    }
    return [
      {
        section,
        employerId: row.EmployerId,
        employerName: employerLabel(row.EmployerId, row.EmployerName),
      },
    ];
  });
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchFieldSectionHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => `${row.employerId}:${row.section}`,
    (row) => row.section,
    QUICK_SEARCH_LIMIT,
  );
}

async function searchUploadHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchUploadHit[]> {
  const uploadIdText = Prisma.sql`CAST(Upload.UploadID AS varchar(20))`;
  const uploadStatus = Prisma.sql`Upload.Status`;
  const creatorFirst = Prisma.sql`Creator.FName`;
  const creatorLast = Prisma.sql`Creator.LName`;
  const uploadContains = [uploadIdText, uploadStatus, creatorFirst, creatorLast];
  const rows = await db.$queryRaw<
    Array<{
      UploadID: number;
      EmployerID: number | null;
      Status: string | null;
      UploadType: string | null;
      CreatedByName: string | null;
      EmployerName: string | null;
    }>
  >`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        Upload.UploadID,
        Upload.EmployerID,
        Upload.Status,
        Upload.UploadType,
        LTRIM(RTRIM(CONCAT_WS(' ', Creator.FName, Creator.LName))) AS CreatedByName,
        Employer.EmployerName
    FROM dbo.TEmployeeDetail_Upload AS Upload
    LEFT JOIN dbo.TEmployee AS Creator
        ON Creator.EmployeeId = Upload.CreatedBy
    LEFT JOIN dbo.TEmployerDetails AS Employer
        ON Employer.Employerid = Upload.EmployerID
    WHERE Upload.EmployerID > 0
        AND ${
          fuzzy
            ? fuzzyMatch([creatorFirst, creatorLast], q)
            : containsMatch(uploadContains, q)
        }
    ORDER BY
        ${preferEmployer(Prisma.sql`Upload.EmployerID`, employerId)}
        Upload.UploadID DESC
  `;
  const hits = rows.flatMap((row) => {
    if (row.EmployerID == null || row.UploadID <= 0) {
      return [];
    }
    return [
      {
        uploadId: row.UploadID,
        employerId: row.EmployerID,
        employerName: employerLabel(row.EmployerID, row.EmployerName),
        status: row.Status,
        uploadType: row.UploadType,
        createdByName: row.CreatedByName?.trim() || null,
      },
    ];
  });
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchUploadHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => `${row.employerId}:${row.uploadId}`,
    (row) => row.createdByName ?? "",
    QUICK_SEARCH_LIMIT,
  );
}

async function searchChangeRequestHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
  fuzzy = false,
  skipFuzzy = false,
): Promise<QuickSearchChangeRequestHit[]> {
  const pattern = likeContains(q);
  const requestIdText = Prisma.sql`CONVERT(NVARCHAR(20), ChangeRequest.ChangeRequestId)`;
  const subjectNumber = Prisma.sql`SubjectInfo.EmploymentNumber`;
  const subjectFirst = Prisma.sql`Subject.FName`;
  const subjectLast = Prisma.sql`Subject.LName`;
  const subjectFull = Prisma.sql`LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))`;
  const requestPage = Prisma.sql`ChangeRequest.PageName`;
  const requestContains = [
    requestIdText,
    subjectNumber,
    subjectFirst,
    subjectLast,
    subjectFull,
    requestPage,
  ];
  const rows = await db.$queryRaw<
    Array<{
      ChangeRequestId: number;
      EmployerId: number | null;
      EmploymentNumber: string | null;
      EmployeeName: string | null;
      PageName: string | null;
      EmployerName: string | null;
    }>
  >`
    SELECT TOP (${fuzzy ? FUZZY_TOP : TOP})
        ChangeRequest.ChangeRequestId,
        ChangeRequest.EmployerId,
        SubjectInfo.EmploymentNumber,
        LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName))) AS EmployeeName,
        ChangeRequest.PageName,
        Employer.EmployerName
    FROM dbo.TMyDetailsChangeRequests AS ChangeRequest
    INNER JOIN dbo.TEmployee AS Subject
        ON Subject.EmployeeId = ChangeRequest.EmployeeId
    LEFT JOIN dbo.TEmployeeInfo AS SubjectInfo
        ON SubjectInfo.EmployeeId = ChangeRequest.EmployeeId
    LEFT JOIN dbo.TEmployerDetails AS Employer
        ON Employer.Employerid = ChangeRequest.EmployerId
    WHERE ChangeRequest.EmployerId > 0
        AND (
            ${
              fuzzy
                ? fuzzyMatch([subjectFirst, subjectLast, subjectFull, requestPage], q)
                : containsMatch(requestContains, q)
            }
            OR EXISTS (
                SELECT 1
                FROM dbo.TMyDetailsChangeRequestDetails AS Detail
                WHERE Detail.ChangeRequestId = ChangeRequest.ChangeRequestId
                    AND Detail.SectionName LIKE ${pattern}
            )
        )
    ORDER BY
        ${preferEmployer(Prisma.sql`ChangeRequest.EmployerId`, employerId)}
        ChangeRequest.ChangeRequestId DESC
  `;
  const hits = rows.flatMap((row) => {
    if (row.EmployerId == null || row.ChangeRequestId <= 0) {
      return [];
    }
    return [
      {
        changeRequestId: row.ChangeRequestId,
        employerId: row.EmployerId,
        employerName: employerLabel(row.EmployerId, row.EmployerName),
        employmentNumber: row.EmploymentNumber,
        employeeName: row.EmployeeName?.trim() || "Employee",
        pageName: row.PageName,
      },
    ];
  });
  if (fuzzy || skipFuzzy || !needsFuzzy(q, hits.length)) {
    return hits;
  }
  const extra = await searchChangeRequestHits(db, q, employerId, true);
  return mergeFuzzyHits(
    q,
    hits,
    extra,
    (row) => `${row.employerId}:${row.changeRequestId}`,
    (row) => `${row.employeeName} ${row.pageName ?? ""} ${row.employmentNumber ?? ""}`,
    QUICK_SEARCH_LIMIT,
  );
}

async function searchSeparationHits(
  db: HrmsDb,
  q: string,
  employerId: number | null,
): Promise<QuickSearchSeparationHit[]> {
  if (!/^\d+$/.test(q)) {
    return [];
  }
  const id = Number(q);
  if (!Number.isInteger(id) || id <= 0) {
    return [];
  }
  const employerFilter =
    employerId == null ? Prisma.empty : Prisma.sql`AND Employee.Employerid = ${employerId}`;
  const resignations = await db.$queryRaw<
    Array<{
      CaseId: number;
      EmployerId: number;
      EmployerName: string | null;
      EmploymentNumber: string | null;
      EmployeeName: string | null;
      ApproveStatus: string | null;
    }>
  >`
    SELECT TOP (${TOP})
        RD.ResignationDetailId AS CaseId,
        Employee.Employerid AS EmployerId,
        Employer.EmployerName,
        EmployeeInfo.EmploymentNumber,
        LTRIM(RTRIM(CONCAT_WS(' ', Employee.FName, Employee.MiddleName, Employee.LName))) AS EmployeeName,
        RD.ApproveStatus
    FROM dbo.TResignationDetails AS RD
    INNER JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = RD.EmployeeId
    LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = RD.EmployeeId
    LEFT JOIN dbo.TEmployerDetails AS Employer
        ON Employer.Employerid = Employee.Employerid
    WHERE RD.ResignationDetailId = ${id}
        AND Employee.Employerid > 0
        ${employerFilter}
    ORDER BY RD.ResignationDetailId DESC
  `;
  const terminations = await db.$queryRaw<
    Array<{
      CaseId: number;
      EmployerId: number;
      EmployerName: string | null;
      EmploymentNumber: string | null;
      EmployeeName: string | null;
      ApproveStatus: string | null;
    }>
  >`
    SELECT TOP (${TOP})
        TD.TerminationDetailId AS CaseId,
        Employee.Employerid AS EmployerId,
        Employer.EmployerName,
        EmployeeInfo.EmploymentNumber,
        LTRIM(RTRIM(CONCAT_WS(' ', Employee.FName, Employee.MiddleName, Employee.LName))) AS EmployeeName,
        TD.ApproveStatus
    FROM dbo.TTerminationDetail AS TD
    INNER JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = TD.EmployeeId
    LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = TD.EmployeeId
    LEFT JOIN dbo.TEmployerDetails AS Employer
        ON Employer.Employerid = Employee.Employerid
    WHERE TD.TerminationDetailId = ${id}
        AND Employee.Employerid > 0
        ${employerFilter}
    ORDER BY TD.TerminationDetailId DESC
  `;
  return [
    ...resignations.map((row) => ({
      kind: "resignation" as const,
      caseId: row.CaseId,
      employerId: row.EmployerId,
      employerName: employerLabel(row.EmployerId, row.EmployerName),
      employmentNumber: row.EmploymentNumber?.trim() ?? "",
      employeeName: row.EmployeeName?.trim() || "Employee",
      approveStatus: row.ApproveStatus,
    })),
    ...terminations.map((row) => ({
      kind: "termination" as const,
      caseId: row.CaseId,
      employerId: row.EmployerId,
      employerName: employerLabel(row.EmployerId, row.EmployerName),
      employmentNumber: row.EmploymentNumber?.trim() ?? "",
      employeeName: row.EmployeeName?.trim() || "Employee",
      approveStatus: row.ApproveStatus,
    })),
  ].slice(0, QUICK_SEARCH_LIMIT);
}

/**
 * Cross-employer Console lookups. A short query returns empty lists.
 * One failed kind is omitted so the other kinds still return.
 */
export async function searchConsoleRecords(
  db: HrmsDb,
  query: string,
  employerId?: number | null,
  employeeQuery?: string | null,
): Promise<ConsoleQuickSearchRecords> {
  const q = searchText(query);
  if (q == null) {
    return emptyConsoleSearch();
  }
  const employeeText = searchText(employeeQuery ?? "") ?? q;
  const contextId = contextEmployerId(employerId);
  const collect = async (skipFuzzy: boolean): Promise<ConsoleQuickSearchRecords> => {
    const [
      employers,
      employees,
      roles,
      workflows,
      workflowGroups,
      workflowPages,
      fields,
      fieldSections,
      uploads,
      changeRequests,
      separations,
    ] = await Promise.all([
      settled(() => searchEmployerHits(db, q, contextId, false, skipFuzzy)),
      settled(() => searchEmployeeHits(db, employeeText, contextId, false, skipFuzzy)),
      settled(() => searchRoleHits(db, q, contextId, false, skipFuzzy)),
      settled(() => searchWorkflowHits(db, q, contextId, false, skipFuzzy)),
      settled(() => searchWorkflowGroupHits(db, q, contextId, false, skipFuzzy)),
      contextId == null
        ? Promise.resolve([])
        : settled(() => searchWorkflowPageHits(db, q, contextId, false, skipFuzzy)),
      settled(() => searchFieldHits(db, q, contextId, false, skipFuzzy)),
      settled(() => searchFieldSectionHits(db, q, contextId, false, skipFuzzy)),
      settled(() => searchUploadHits(db, q, contextId, false, skipFuzzy)),
      settled(() => searchChangeRequestHits(db, q, contextId, false, skipFuzzy)),
      settled(() => searchSeparationHits(db, q, employerId == null ? null : contextId)),
    ]);
    return {
      employers,
      employees,
      roles,
      workflows,
      workflowGroups,
      workflowPages,
      fields,
      fieldSections,
      uploads,
      changeRequests,
      separations,
    };
  };

  const exact = await collect(true);
  const exactCount =
    exact.employers.length +
    exact.employees.length +
    exact.roles.length +
    exact.workflows.length +
    exact.workflowGroups.length +
    exact.workflowPages.length +
    exact.fields.length +
    exact.fieldSections.length +
    exact.uploads.length +
    exact.changeRequests.length +
    exact.separations.length;
  if (exactCount >= 3) {
    return exact;
  }
  return collect(false);
}
