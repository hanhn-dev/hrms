import { Prisma } from "../../generated/prisma/client";
import type { HrmsDb } from "../../shared/client";
import { parseEmployerId } from "../../shared/ids";
import { asIso } from "../../shared/iso";
import {
  likeContains,
  pageQuery,
  searchText,
  totalCountOf,
  type PageResult,
} from "../../shared/page.ts";
import {
  parseSeparationStatus,
  resignationStage,
  terminationStage,
  type SeparationStage,
  type SeparationStatusFilter,
} from "./status";

export type SeparationListFilters = {
  page?: number | null;
  pageSize?: number | null;
  q?: string | null;
  status?: string | null;
  employeeId?: number | null;
};

export type ResignationListItem = {
  resignationDetailId: number;
  employeeId: number;
  employmentNumber: string;
  fullName: string;
  separationType: string | null;
  reason: string | null;
  approveStatus: string | null;
  stage: SeparationStage;
  isClosed: boolean;
  resignationDate: string | null;
  lastWorkingDate: string | null;
  requestedReleavingDate: string | null;
  actualReleavingDate: string | null;
  employeeActive: string | null;
};

export type TerminationListItem = {
  terminationDetailId: number;
  employeeId: number;
  employmentNumber: string;
  fullName: string;
  separationType: string | null;
  reason: string | null;
  approveStatus: string | null;
  stage: SeparationStage;
  isClosed: boolean;
  createdDate: string | null;
  lastWorkingDate: string | null;
  requestedLastWorkingDate: string | null;
  employeeActive: string | null;
};

export type ClearanceListItem = {
  kind: "resignation" | "termination";
  activityDetailId: number;
  caseId: number | null;
  employeeId: number;
  employmentNumber: string;
  fullName: string;
  activityName: string | null;
  approveStatus: string | null;
  dueDate: string | null;
  onHold: string | null;
};

export type FnfListItem = {
  fnfId: number;
  employeeId: number;
  employmentNumber: string;
  fullName: string;
  separationType: string | null;
  fnfStatus: string | null;
  customFnfStatus: string | null;
  lastWorkingDate: string | null;
  resignationDetailId: number | null;
  terminationDetailId: number | null;
  isPullback: boolean;
};

export type DeactivationListItem = {
  kind: "resignation" | "termination";
  caseId: number;
  employeeId: number;
  employmentNumber: string;
  fullName: string;
  approveStatus: string | null;
  lastWorkingDate: string | null;
  employeeActive: string | null;
  autoDeactivationStatus: string | null;
  autoDeactivationReason: string | null;
};

export type ResignationListPage = PageResult<ResignationListItem>;
export type TerminationListPage = PageResult<TerminationListItem>;
export type ClearanceListPage = PageResult<ClearanceListItem>;
export type FnfListPage = PageResult<FnfListItem>;
export type DeactivationListPage = PageResult<DeactivationListItem>;

const NAME_SQL = Prisma.sql`LTRIM(RTRIM(CONCAT_WS(' ', Employee.FName, Employee.MiddleName, Employee.LName)))`;

function numericId(query: string | null): number | null {
  if (query == null || !/^\d+$/.test(query)) {
    return null;
  }
  const value = Number(query);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function resignationStatusSql(status: SeparationStatusFilter): Prisma.Sql {
  if (status === "pending") return Prisma.sql`AND RD.ApproveStatus = 'Pending'`;
  if (status === "approved") return Prisma.sql`AND RD.ApproveStatus = 'Approved'`;
  if (status === "rejected") return Prisma.sql`AND RD.ApproveStatus = 'Rejected'`;
  if (status === "pullback") return Prisma.sql`AND RD.ApproveStatus = 'Pullback'`;
  if (status === "closed") return Prisma.sql`AND ISNULL(RD.IsResignationClose, 0) = 1`;
  if (status === "none") return Prisma.sql`AND RD.ApproveStatus IS NULL`;
  return Prisma.empty;
}

function terminationStatusSql(status: SeparationStatusFilter): Prisma.Sql {
  if (status === "pending" || status === "approved") {
    return Prisma.sql`AND TD.ApproveStatus = 'Initiated'`;
  }
  if (status === "pullback") return Prisma.sql`AND TD.ApproveStatus = 'Pullback'`;
  if (status === "closed") return Prisma.sql`AND ISNULL(TD.IsTerminationClose, 0) = 1`;
  if (status === "rejected" || status === "none") return Prisma.sql`AND 1 = 0`;
  return Prisma.empty;
}

function clearanceStatusSql(status: SeparationStatusFilter): Prisma.Sql {
  if (status === "pending") return Prisma.sql`AND Activity.ApproveStatus = 'P'`;
  if (status === "approved") return Prisma.sql`AND Activity.ApproveStatus = 'C'`;
  if (status === "rejected") return Prisma.sql`AND Activity.ApproveStatus = 'R'`;
  if (status === "none") return Prisma.sql`AND Activity.ApproveStatus IS NULL`;
  return Prisma.empty;
}

function fnfStatusSql(status: SeparationStatusFilter): Prisma.Sql {
  if (status === "pending") return Prisma.sql`AND FNF.FNFStatus = 'Pending'`;
  if (status === "approved") return Prisma.sql`AND FNF.FNFStatus = 'Approved'`;
  if (status === "rejected") return Prisma.sql`AND FNF.FNFStatus IN ('Reject', 'Rejected')`;
  if (status === "pullback") return Prisma.sql`AND (FNF.FNFStatus = 'Pullback' OR ISNULL(FNF.IsPullback, 0) = 1)`;
  if (status === "closed") return Prisma.sql`AND FNF.FNFStatus = 'Closed'`;
  if (status === "none") return Prisma.sql`AND FNF.FNFStatus IS NULL`;
  return Prisma.empty;
}

function personSearchSql(
  pattern: string | null,
  id: number | null,
  idColumn: Prisma.Sql,
): Prisma.Sql {
  if (pattern == null) {
    return Prisma.empty;
  }
  if (id != null) {
    return Prisma.sql`AND (
      EmployeeInfo.EmploymentNumber LIKE ${pattern}
      OR ${NAME_SQL} LIKE ${pattern}
      OR ${idColumn} = ${id}
    )`;
  }
  return Prisma.sql`AND (
    EmployeeInfo.EmploymentNumber LIKE ${pattern}
    OR ${NAME_SQL} LIKE ${pattern}
  )`;
}

function asFlag(value: boolean | number | null | undefined): boolean {
  return value === true || value === 1;
}

function asText(value: string | boolean | null | undefined): string | null {
  if (value == null) return null;
  return String(value);
}

export async function listResignations(
  db: HrmsDb,
  employerId: number,
  filters: SeparationListFilters = {},
): Promise<ResignationListPage> {
  const tenantId = parseEmployerId(employerId);
  const paging = pageQuery(filters.page, filters.pageSize);
  const q = searchText(filters.q);
  const pattern = q == null ? null : likeContains(q);
  const status = parseSeparationStatus(filters.status);
  const employeeFilter =
    filters.employeeId != null && Number.isInteger(filters.employeeId) && filters.employeeId > 0
      ? Prisma.sql`AND RD.EmployeeId = ${filters.employeeId}`
      : Prisma.empty;
  const rows = await db.$queryRaw<
    Array<{
      ResignationDetailId: number;
      EmployeeId: number;
      EmploymentNumber: string | null;
      FullName: string | null;
      SeparationTypeDescription: string | null;
      ResignationDescription: string | null;
      ApproveStatus: string | null;
      IsResignationClose: boolean | number | null;
      ResignationDate: Date | string | null;
      LastWorkingDate: Date | string | null;
      RequestedReleavingDate: Date | string | null;
      ActualReleavingDate: Date | string | null;
      IsActive: string | null;
      TotalCount: number | bigint | null;
    }>
  >`
    SELECT
        RD.ResignationDetailId,
        RD.EmployeeId,
        EmployeeInfo.EmploymentNumber,
        ${NAME_SQL} AS FullName,
        ST.SeparationTypeDescription,
        Reason.ResignationDescription,
        RD.ApproveStatus,
        RD.IsResignationClose,
        RD.ResignationDate,
        RD.LastWorkingDate,
        RD.RequestedReleavingDate,
        RD.ActualReleavingDate,
        Employee.IsActive,
        COUNT(*) OVER() AS TotalCount
    FROM dbo.TResignationDetails AS RD
    INNER JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = RD.EmployeeId
    LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = RD.EmployeeId
    LEFT JOIN dbo.TSeparationType AS ST
        ON ST.SeparationTypeId = RD.SeparationTypeId
    LEFT JOIN dbo.TResignation AS Reason
        ON Reason.ResignationId = RD.ResignationId
    WHERE Employee.Employerid = ${tenantId}
        ${employeeFilter}
        ${resignationStatusSql(status)}
        ${personSearchSql(pattern, numericId(q), Prisma.sql`RD.ResignationDetailId`)}
    ORDER BY RD.ResignationDetailId DESC
    OFFSET ${paging.offset} ROWS FETCH NEXT ${paging.pageSize} ROWS ONLY
  `;
  return {
    rows: rows.map((row) => {
      const lastWorkingDate = asIso(row.LastWorkingDate);
      const isClosed = asFlag(row.IsResignationClose);
      return {
        resignationDetailId: row.ResignationDetailId,
        employeeId: row.EmployeeId,
        employmentNumber: row.EmploymentNumber ?? "",
        fullName: row.FullName ?? "",
        separationType: row.SeparationTypeDescription,
        reason: row.ResignationDescription,
        approveStatus: row.ApproveStatus,
        stage: resignationStage({
          approveStatus: row.ApproveStatus,
          isClosed,
          lastWorkingDate,
          employeeActive: row.IsActive,
        }),
        isClosed,
        resignationDate: asIso(row.ResignationDate),
        lastWorkingDate,
        requestedReleavingDate: asIso(row.RequestedReleavingDate),
        actualReleavingDate: asIso(row.ActualReleavingDate),
        employeeActive: asText(row.IsActive),
      };
    }),
    totalCount: totalCountOf(rows[0]?.TotalCount),
    page: paging.page,
    pageSize: paging.pageSize,
  };
}

export async function listTerminations(
  db: HrmsDb,
  employerId: number,
  filters: SeparationListFilters = {},
): Promise<TerminationListPage> {
  const tenantId = parseEmployerId(employerId);
  const paging = pageQuery(filters.page, filters.pageSize);
  const q = searchText(filters.q);
  const pattern = q == null ? null : likeContains(q);
  const status = parseSeparationStatus(filters.status);
  const employeeFilter =
    filters.employeeId != null && Number.isInteger(filters.employeeId) && filters.employeeId > 0
      ? Prisma.sql`AND TD.EmployeeId = ${filters.employeeId}`
      : Prisma.empty;
  const rows = await db.$queryRaw<
    Array<{
      TerminationDetailId: number;
      EmployeeId: number;
      EmploymentNumber: string | null;
      FullName: string | null;
      SeparationTypeDescription: string | null;
      TerminationReason: string | null;
      ApproveStatus: string | null;
      IsTerminationClose: boolean | number | null;
      CreatedDate: Date | string | null;
      LastWorkingDate: Date | string | null;
      RequestedLastWorkingDate: Date | string | null;
      IsActive: string | null;
      TotalCount: number | bigint | null;
    }>
  >`
    SELECT
        TD.TerminationDetailId,
        TD.EmployeeId,
        EmployeeInfo.EmploymentNumber,
        ${NAME_SQL} AS FullName,
        ST.SeparationTypeDescription,
        Reason.TerminationReason,
        TD.ApproveStatus,
        TD.IsTerminationClose,
        TD.CreatedDate,
        TD.LastWorkingDate,
        TD.RequestedLastWorkingDate,
        Employee.IsActive,
        COUNT(*) OVER() AS TotalCount
    FROM dbo.TTerminationDetail AS TD
    INNER JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = TD.EmployeeId
    LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = TD.EmployeeId
    LEFT JOIN dbo.TSeparationType AS ST
        ON ST.SeparationTypeId = TD.SeparationTypeId
    LEFT JOIN dbo.TTerminationReason AS Reason
        ON Reason.TerminationReasonID = TD.TerminationReasonID
    WHERE Employee.Employerid = ${tenantId}
        AND (TD.EmployerId = ${tenantId} OR TD.EmployerId IS NULL)
        ${employeeFilter}
        ${terminationStatusSql(status)}
        ${personSearchSql(pattern, numericId(q), Prisma.sql`TD.TerminationDetailId`)}
    ORDER BY TD.TerminationDetailId DESC
    OFFSET ${paging.offset} ROWS FETCH NEXT ${paging.pageSize} ROWS ONLY
  `;
  return {
    rows: rows.map((row) => {
      const lastWorkingDate = asIso(row.LastWorkingDate);
      const isClosed = asFlag(row.IsTerminationClose);
      return {
        terminationDetailId: row.TerminationDetailId,
        employeeId: row.EmployeeId ?? 0,
        employmentNumber: row.EmploymentNumber ?? "",
        fullName: row.FullName ?? "",
        separationType: row.SeparationTypeDescription,
        reason: row.TerminationReason,
        approveStatus: row.ApproveStatus,
        stage: terminationStage({
          approveStatus: row.ApproveStatus,
          isClosed,
          lastWorkingDate,
          employeeActive: row.IsActive,
        }),
        isClosed,
        createdDate: asIso(row.CreatedDate),
        lastWorkingDate,
        requestedLastWorkingDate: asIso(row.RequestedLastWorkingDate),
        employeeActive: asText(row.IsActive),
      };
    }),
    totalCount: totalCountOf(rows[0]?.TotalCount),
    page: paging.page,
    pageSize: paging.pageSize,
  };
}

export async function listClearanceActivities(
  db: HrmsDb,
  employerId: number,
  filters: SeparationListFilters = {},
): Promise<ClearanceListPage> {
  const tenantId = parseEmployerId(employerId);
  const paging = pageQuery(filters.page, filters.pageSize);
  const q = searchText(filters.q);
  const pattern = q == null ? null : likeContains(q);
  const status = parseSeparationStatus(filters.status);
  const search = personSearchSql(pattern, numericId(q), Prisma.sql`Activity.ActivityDetailId`);
  const rows = await db.$queryRaw<
    Array<{
      Kind: string;
      ActivityDetailId: number;
      CaseId: number | null;
      EmployeeId: number;
      EmploymentNumber: string | null;
      FullName: string | null;
      ActivityName: string | null;
      ApproveStatus: string | null;
      DueDate: Date | string | null;
      ActivityOnHold: string | null;
      TotalCount: number | bigint | null;
    }>
  >`
    SELECT *
    FROM (
        SELECT
            'resignation' AS Kind,
            Activity.ActivityDetailId,
            Activity.ResignationDetailid AS CaseId,
            Activity.EmployeeId,
            EmployeeInfo.EmploymentNumber,
            ${NAME_SQL} AS FullName,
            Master.ActivityName,
            Activity.ApproveStatus,
            Activity.DueDate,
            Activity.ActivityOnHold,
            COUNT(*) OVER() AS TotalCount
        FROM dbo.TActivityDetails AS Activity
        INNER JOIN dbo.TEmployee AS Employee
            ON Employee.EmployeeId = Activity.EmployeeId
        LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
            ON EmployeeInfo.EmployeeId = Activity.EmployeeId
        LEFT JOIN dbo.TActivityMaster AS Master
            ON Master.ActivityID = Activity.ActivityID
        WHERE Employee.Employerid = ${tenantId}
            ${clearanceStatusSql(status)}
            ${search}
        UNION ALL
        SELECT
            'termination' AS Kind,
            Activity.ActivityDetailId,
            Activity.TerminationDetailId AS CaseId,
            Activity.EmployeeId,
            EmployeeInfo.EmploymentNumber,
            ${NAME_SQL} AS FullName,
            Master.ActivityName,
            Activity.ApproveStatus,
            Activity.DueDate,
            Activity.ActivityOnHold,
            0 AS TotalCount
        FROM dbo.TTerminationActivityDetails AS Activity
        INNER JOIN dbo.TEmployee AS Employee
            ON Employee.EmployeeId = Activity.EmployeeId
        LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
            ON EmployeeInfo.EmployeeId = Activity.EmployeeId
        LEFT JOIN dbo.TActivityMaster AS Master
            ON Master.ActivityID = Activity.ActivityID
        WHERE Employee.Employerid = ${tenantId}
            ${clearanceStatusSql(status)}
            ${search}
    ) AS Activity
    ORDER BY Activity.ActivityDetailId DESC
    OFFSET ${paging.offset} ROWS FETCH NEXT ${paging.pageSize} ROWS ONLY
  `;
  const counted = await db.$queryRaw<Array<{ TotalCount: number | bigint | null }>>`
    SELECT COUNT(*) AS TotalCount
    FROM (
        SELECT Activity.ActivityDetailId
        FROM dbo.TActivityDetails AS Activity
        INNER JOIN dbo.TEmployee AS Employee
            ON Employee.EmployeeId = Activity.EmployeeId
        LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
            ON EmployeeInfo.EmployeeId = Activity.EmployeeId
        WHERE Employee.Employerid = ${tenantId}
            ${clearanceStatusSql(status)}
            ${search}
        UNION ALL
        SELECT Activity.ActivityDetailId
        FROM dbo.TTerminationActivityDetails AS Activity
        INNER JOIN dbo.TEmployee AS Employee
            ON Employee.EmployeeId = Activity.EmployeeId
        LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
            ON EmployeeInfo.EmployeeId = Activity.EmployeeId
        WHERE Employee.Employerid = ${tenantId}
            ${clearanceStatusSql(status)}
            ${search}
    ) AS Activity
  `;
  return {
    rows: rows.map((row) => ({
      kind: row.Kind === "termination" ? "termination" : "resignation",
      activityDetailId: row.ActivityDetailId,
      caseId: row.CaseId,
      employeeId: row.EmployeeId,
      employmentNumber: row.EmploymentNumber ?? "",
      fullName: row.FullName ?? "",
      activityName: row.ActivityName,
      approveStatus: row.ApproveStatus,
      dueDate: asIso(row.DueDate),
      onHold: row.ActivityOnHold,
    })),
    totalCount: totalCountOf(counted[0]?.TotalCount),
    page: paging.page,
    pageSize: paging.pageSize,
  };
}

export async function listFnfCases(
  db: HrmsDb,
  employerId: number,
  filters: SeparationListFilters = {},
): Promise<FnfListPage> {
  const tenantId = parseEmployerId(employerId);
  const paging = pageQuery(filters.page, filters.pageSize);
  const q = searchText(filters.q);
  const pattern = q == null ? null : likeContains(q);
  const status = parseSeparationStatus(filters.status);
  const rows = await db.$queryRaw<
    Array<{
      FNFId: number;
      EmployeeID: number;
      EmploymentNumber: string | null;
      FullName: string | null;
      SeparationType: string | null;
      FNFStatus: string | null;
      CustomFNFStatus: string | null;
      LastWorkingDate: Date | string | null;
      ResignationDetailId: number | null;
      TerminationDetailId: number | null;
      IsPullback: boolean | number | null;
      TotalCount: number | bigint | null;
    }>
  >`
    SELECT
        FNF.FNFId,
        FNF.EmployeeID,
        EmployeeInfo.EmploymentNumber,
        ${NAME_SQL} AS FullName,
        FNF.SeparationType,
        FNF.FNFStatus,
        FNF.CustomFNFStatus,
        FNF.LastWorkingDate,
        FNF.ResignationDetailId,
        FNF.TerminationDetailId,
        FNF.IsPullback,
        COUNT(*) OVER() AS TotalCount
    FROM dbo.TEmployeeFNFMaster AS FNF
    INNER JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = FNF.EmployeeID
    LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = FNF.EmployeeID
    WHERE Employee.Employerid = ${tenantId}
        AND (FNF.EmployerID = ${tenantId} OR FNF.EmployerID IS NULL)
        ${fnfStatusSql(status)}
        ${personSearchSql(pattern, numericId(q), Prisma.sql`FNF.FNFId`)}
    ORDER BY FNF.FNFId DESC
    OFFSET ${paging.offset} ROWS FETCH NEXT ${paging.pageSize} ROWS ONLY
  `;
  return {
    rows: rows.map((row) => ({
      fnfId: row.FNFId,
      employeeId: row.EmployeeID,
      employmentNumber: row.EmploymentNumber ?? "",
      fullName: row.FullName ?? "",
      separationType: row.SeparationType,
      fnfStatus: row.FNFStatus,
      customFnfStatus: row.CustomFNFStatus,
      lastWorkingDate: asIso(row.LastWorkingDate),
      resignationDetailId: row.ResignationDetailId,
      terminationDetailId: row.TerminationDetailId,
      isPullback: asFlag(row.IsPullback),
    })),
    totalCount: totalCountOf(rows[0]?.TotalCount),
    page: paging.page,
    pageSize: paging.pageSize,
  };
}

export async function listDueDeactivations(
  db: HrmsDb,
  employerId: number,
  filters: SeparationListFilters = {},
): Promise<DeactivationListPage> {
  const tenantId = parseEmployerId(employerId);
  const paging = pageQuery(filters.page, filters.pageSize);
  const q = searchText(filters.q);
  const pattern = q == null ? null : likeContains(q);
  const search = personSearchSql(pattern, numericId(q), Prisma.sql`Cases.CaseId`);
  const rows = await db.$queryRaw<
    Array<{
      Kind: string;
      CaseId: number;
      EmployeeId: number;
      EmploymentNumber: string | null;
      FullName: string | null;
      ApproveStatus: string | null;
      LastWorkingDate: Date | string | null;
      IsActive: string | null;
      DeactivationStatus: string | null;
      DeactivationFailedReason: string | null;
      TotalCount: number | bigint | null;
    }>
  >`
    SELECT
        Cases.Kind,
        Cases.CaseId,
        Cases.EmployeeId,
        Cases.EmploymentNumber,
        Cases.FullName,
        Cases.ApproveStatus,
        Cases.LastWorkingDate,
        Cases.IsActive,
        AutoDeact.DeactivationStatus,
        AutoDeact.DeactivationFailedReason,
        COUNT(*) OVER() AS TotalCount
    FROM (
        SELECT
            'resignation' AS Kind,
            RD.ResignationDetailId AS CaseId,
            RD.EmployeeId,
            EmployeeInfo.EmploymentNumber,
            ${NAME_SQL} AS FullName,
            RD.ApproveStatus,
            RD.LastWorkingDate,
            Employee.IsActive
        FROM dbo.TResignationDetails AS RD
        INNER JOIN dbo.TEmployee AS Employee
            ON Employee.EmployeeId = RD.EmployeeId
        LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
            ON EmployeeInfo.EmployeeId = RD.EmployeeId
        WHERE Employee.Employerid = ${tenantId}
            AND RD.ApproveStatus = 'Approved'
            AND ISNULL(RD.IsResignationClose, 0) = 0
            AND RD.LastWorkingDate IS NOT NULL
            AND RD.LastWorkingDate <= CAST(GETDATE() AS DATE)
            AND Employee.IsActive = 'Y'
            ${search}
        UNION ALL
        SELECT
            'termination' AS Kind,
            TD.TerminationDetailId AS CaseId,
            TD.EmployeeId,
            EmployeeInfo.EmploymentNumber,
            ${NAME_SQL} AS FullName,
            TD.ApproveStatus,
            TD.LastWorkingDate,
            Employee.IsActive
        FROM dbo.TTerminationDetail AS TD
        INNER JOIN dbo.TEmployee AS Employee
            ON Employee.EmployeeId = TD.EmployeeId
        LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
            ON EmployeeInfo.EmployeeId = TD.EmployeeId
        WHERE Employee.Employerid = ${tenantId}
            AND TD.ApproveStatus <> 'Pullback'
            AND ISNULL(TD.IsTerminationClose, 0) = 0
            AND TD.LastWorkingDate IS NOT NULL
            AND TD.LastWorkingDate <= CAST(GETDATE() AS DATE)
            AND Employee.IsActive = 'Y'
            ${search}
    ) AS Cases
    OUTER APPLY (
        SELECT TOP (1)
            AutoRow.DeactivationStatus,
            AutoRow.DeactivationFailedReason
        FROM dbo.tEmployeeAutoDeactivationDetails AS AutoRow
        WHERE AutoRow.EmployeeId = Cases.EmployeeId
        ORDER BY AutoRow.CreatedDate DESC
    ) AS AutoDeact
    ORDER BY Cases.LastWorkingDate, Cases.CaseId
    OFFSET ${paging.offset} ROWS FETCH NEXT ${paging.pageSize} ROWS ONLY
  `;
  return {
    rows: rows.map((row) => ({
      kind: row.Kind === "termination" ? "termination" : "resignation",
      caseId: row.CaseId,
      employeeId: row.EmployeeId,
      employmentNumber: row.EmploymentNumber ?? "",
      fullName: row.FullName ?? "",
      approveStatus: row.ApproveStatus,
      lastWorkingDate: asIso(row.LastWorkingDate),
      employeeActive: row.IsActive,
      autoDeactivationStatus: row.DeactivationStatus,
      autoDeactivationReason: row.DeactivationFailedReason,
    })),
    totalCount: totalCountOf(rows[0]?.TotalCount),
    page: paging.page,
    pageSize: paging.pageSize,
  };
}
