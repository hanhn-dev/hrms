import type { HrmsDb } from "../../shared/client";
import {
  employeeIdSchema,
  parseCommaIdList,
  parseEmployerId,
  roleIdSchema,
} from "../../shared/ids";

/** My Details left-nav menu (`tMenuDetails.MenuId`). */
export const MY_DETAILS_MENU_ID = 5;

/**
 * Classic "Employee Summary" tab under My Details — the React UI labels it
 * All Employees. Matches `PageTabId.MyDetails` / `SP_GetActiveInactiveFlagForRole`.
 */
export const ALL_EMPLOYEES_TAB_ID = 59;

export type AllEmployeesAccessRow = {
  roleWisePageId: number | null;
  roleId: number;
  employerId: number;
  menuId: number;
  tabId: number;
  activeFlag: "Y" | "N" | null;
  inActiveFlag: "Y" | "N" | null;
  employeeIds: string | null;
  source: "employer" | "global" | "none";
};

export type AllEmployeesAccess = {
  roleId: number | null;
  employeeId: number;
  employerId: number;
  menuId: number;
  tabId: number;
  active: boolean;
  inactive: boolean;
  employeeListed: boolean;
  roleHasMyDetailsPage: boolean;
  /** True when Active or Inactive is Y and this employee is in EmployeeIds. */
  hasAccess: boolean;
  row: AllEmployeesAccessRow;
};

type Tx = Parameters<Parameters<HrmsDb["$transaction"]>[0]>[0];

type AccessQueryRow = {
  RoleWisePageId: number;
  RoleId: number;
  EmployerId: number;
  Menuid: number | null;
  Tabid: number | null;
  ActiveFlag: string | null;
  InActiveFlag: string | null;
  EmployeeIds: string | null;
};

function asYn(value: string | null | undefined): "Y" | "N" | null {
  if (value == null) {
    return null;
  }
  const upper = value.trim().toUpperCase();
  if (upper === "Y") {
    return "Y";
  }
  if (upper === "N") {
    return "N";
  }
  return null;
}

/** Whether `employeeId` appears in a comma-separated EmployeeIds list. */
export function employeeIdInList(
  employeeIds: string | null | undefined,
  employeeId: number,
): boolean {
  return parseCommaIdList(employeeIds).includes(employeeId);
}

/** Append `employeeId` if missing; returns a stable comma list. */
export function appendEmployeeId(
  employeeIds: string | null | undefined,
  employeeId: number,
): string {
  const ids = parseCommaIdList(employeeIds);
  if (!ids.includes(employeeId)) {
    ids.push(employeeId);
  }
  return ids.join(",");
}

/** Remove `employeeId` from the list; empty → null. */
export function removeEmployeeId(
  employeeIds: string | null | undefined,
  employeeId: number,
): string | null {
  const ids = parseCommaIdList(employeeIds).filter((id) => id !== employeeId);
  return ids.length === 0 ? null : ids.join(",");
}

function emptyRow(
  roleId: number,
  employerId: number,
): AllEmployeesAccessRow {
  return {
    roleWisePageId: null,
    roleId,
    employerId,
    menuId: MY_DETAILS_MENU_ID,
    tabId: ALL_EMPLOYEES_TAB_ID,
    activeFlag: null,
    inActiveFlag: null,
    employeeIds: null,
    source: "none",
  };
}

function mapRow(
  row: AccessQueryRow,
  source: "employer" | "global",
): AllEmployeesAccessRow {
  return {
    roleWisePageId: row.RoleWisePageId,
    roleId: row.RoleId,
    employerId: row.EmployerId,
    menuId: row.Menuid ?? MY_DETAILS_MENU_ID,
    tabId: row.Tabid ?? ALL_EMPLOYEES_TAB_ID,
    activeFlag: asYn(row.ActiveFlag),
    inActiveFlag: asYn(row.InActiveFlag),
    employeeIds: row.EmployeeIds,
    source,
  };
}

async function roleHasMyDetailsPage(
  db: HrmsDb | Tx,
  employerId: number,
  roleId: number,
): Promise<boolean> {
  const rows = await db.$queryRaw<Array<{ HasPage: number }>>`
    SELECT CASE WHEN EXISTS (
        SELECT 1
        FROM dbo.TRolePagesMapping AS RolePages
        WHERE RolePages.RoleID = ${roleId}
            AND RolePages.PageId = ${MY_DETAILS_MENU_ID}
            AND RolePages.Employerid = ${employerId}
    ) THEN 1 ELSE 0 END AS HasPage
  `;
  return rows[0]?.HasPage === 1;
}

async function findAccessRows(
  db: HrmsDb | Tx,
  employerId: number,
  roleId: number,
): Promise<{ employer: AccessQueryRow | null; global: AccessQueryRow | null }> {
  const rows = await db.$queryRaw<AccessQueryRow[]>`
    SELECT
        Summary.RoleWisePageId,
        Summary.RoleId,
        Summary.EmployerId,
        Summary.Menuid,
        Summary.Tabid,
        Summary.ActiveFlag,
        Summary.InActiveFlag,
        Summary.EmployeeIds
    FROM dbo.TRollWisePageAccess AS Summary
    WHERE Summary.RoleId = ${roleId}
        AND Summary.Tabid = ${ALL_EMPLOYEES_TAB_ID}
        AND Summary.Menuid = ${MY_DETAILS_MENU_ID}
        AND Summary.EmployerId IN (0, ${employerId})
    ORDER BY
        CASE WHEN Summary.EmployerId = ${employerId} THEN 0 ELSE 1 END,
        Summary.RoleWisePageId DESC
  `;
  let employer: AccessQueryRow | null = null;
  let global: AccessQueryRow | null = null;
  for (const row of rows) {
    if (row.EmployerId === employerId && employer == null) {
      employer = row;
    } else if (row.EmployerId === 0 && global == null) {
      global = row;
    }
  }
  return { employer, global };
}

function buildAccessState(input: {
  employerId: number;
  roleId: number | null;
  employeeId: number;
  roleHasMyDetailsPage: boolean;
  employerRow: AccessQueryRow | null;
  globalRow: AccessQueryRow | null;
}): AllEmployeesAccess {
  const { employerId, roleId, employeeId, roleHasMyDetailsPage: hasPage } = input;
  if (roleId == null) {
    return {
      roleId: null,
      employeeId,
      employerId,
      menuId: MY_DETAILS_MENU_ID,
      tabId: ALL_EMPLOYEES_TAB_ID,
      active: false,
      inactive: false,
      employeeListed: false,
      roleHasMyDetailsPage: false,
      hasAccess: false,
      row: emptyRow(0, employerId),
    };
  }

  // SP_GetActiveInactiveFlagForRole unions EmployerId=0 first, then tenant;
  // Node takes the first matching row. Mirror that for hasAccess.
  const globalListed =
    input.globalRow != null &&
    employeeIdInList(input.globalRow.EmployeeIds, employeeId);
  const employerListed =
    input.employerRow != null &&
    employeeIdInList(input.employerRow.EmployeeIds, employeeId);

  let effective: AccessQueryRow | null = null;
  let source: "employer" | "global" | "none" = "none";
  if (globalListed && input.globalRow) {
    effective = input.globalRow;
    source = "global";
  } else if (employerListed && input.employerRow) {
    effective = input.employerRow;
    source = "employer";
  } else if (input.employerRow) {
    effective = input.employerRow;
    source = "employer";
  } else if (input.globalRow) {
    effective = input.globalRow;
    source = "global";
  }

  const row = effective
    ? mapRow(effective, source === "none" ? "employer" : source)
    : emptyRow(roleId, employerId);

  const active = row.activeFlag === "Y";
  const inactive = row.inActiveFlag === "Y";
  const employeeListed = globalListed || employerListed;
  const hasAccess = employeeListed && (active || inactive);

  return {
    roleId,
    employeeId,
    employerId,
    menuId: MY_DETAILS_MENU_ID,
    tabId: ALL_EMPLOYEES_TAB_ID,
    active,
    inactive,
    employeeListed,
    roleHasMyDetailsPage: hasPage,
    hasAccess,
    row,
  };
}

export async function getAllEmployeesAccess(
  db: HrmsDb,
  input: {
    employerId: number;
    roleId: number | null;
    employeeId: number;
  },
): Promise<AllEmployeesAccess> {
  const employerId = parseEmployerId(input.employerId);
  const employeeId = employeeIdSchema.parse(input.employeeId);
  const roleId =
    input.roleId == null ? null : roleIdSchema.parse(input.roleId);

  if (roleId == null) {
    return buildAccessState({
      employerId,
      roleId: null,
      employeeId,
      roleHasMyDetailsPage: false,
      employerRow: null,
      globalRow: null,
    });
  }

  const [hasPage, rows] = await Promise.all([
    roleHasMyDetailsPage(db, employerId, roleId),
    findAccessRows(db, employerId, roleId),
  ]);

  return buildAccessState({
    employerId,
    roleId,
    employeeId,
    roleHasMyDetailsPage: hasPage,
    employerRow: rows.employer,
    globalRow: rows.global,
  });
}

/** Snapshot used by ConfirmWriteModal preview / after. */
export function allEmployeesAccessPreviewRows(
  access: AllEmployeesAccess,
): Array<Record<string, unknown>> {
  return [
    {
      RoleId: access.roleId,
      EmployerId: access.employerId,
      MenuId: access.menuId,
      TabId: access.tabId,
      ActiveFlag: access.row.activeFlag,
      InActiveFlag: access.row.inActiveFlag,
      EmployeeListed: access.employeeListed ? "Y" : "N",
      HasAccess: access.hasAccess ? "Y" : "N",
      RoleHasMyDetailsPage: access.roleHasMyDetailsPage ? "Y" : "N",
      Source: access.row.source,
      RoleWisePageId: access.row.roleWisePageId,
      EmployeeIds: access.row.employeeIds,
    },
  ];
}

async function nextHistoryTransId(tx: Tx, employerId: number): Promise<number> {
  const rows = await tx.$queryRaw<Array<{ NextId: number | bigint | null }>>`
    SELECT ISNULL(MAX(SummaryHistory.RoleWisePageId), 0) + 1 AS NextId
    FROM dbo.TRollWisePageAccessHistory AS SummaryHistory
    WHERE SummaryHistory.EmployerId = ${employerId}
  `;
  return Number(rows[0]?.NextId ?? 1);
}

async function insertHistoryForEmployerRow(
  tx: Tx,
  employerId: number,
  roleId: number,
): Promise<void> {
  const historyTransId = await nextHistoryTransId(tx, employerId);
  await tx.$executeRaw`
    INSERT INTO dbo.TRollWisePageAccessHistory (
        RoleWisePageId,
        RoleId,
        PageModuleId,
        ActiveFlag,
        InActiveFlag,
        EmployerId,
        CreatedBy,
        CreatedDate,
        ModifiedBy,
        ModifiedDate,
        TabId,
        MenuId,
        ModifyDateUtcTime,
        EmployeeIds
    )
    SELECT
        ${historyTransId},
        Summary.RoleId,
        Summary.PageModuleId,
        Summary.ActiveFlag,
        Summary.InActiveFlag,
        Summary.EmployerId,
        Summary.CreatedBy,
        Summary.CreatedDate,
        ISNULL(Summary.ModifiedBy, Summary.CreatedBy),
        ISNULL(Summary.ModifiedDate, Summary.CreatedDate),
        Summary.Tabid,
        Summary.Menuid,
        GETUTCDATE(),
        Summary.EmployeeIds
    FROM dbo.TRollWisePageAccess AS Summary
    WHERE Summary.RoleId = ${roleId}
        AND Summary.EmployerId = ${employerId}
        AND Summary.Menuid = ${MY_DETAILS_MENU_ID}
        AND Summary.Tabid = ${ALL_EMPLOYEES_TAB_ID}
  `;
}

export async function grantAllEmployeesAccess(
  db: HrmsDb,
  input: {
    employerId: number;
    roleId: number;
    employeeId: number;
    createdBy: number;
  },
): Promise<AllEmployeesAccess> {
  const employerId = parseEmployerId(input.employerId);
  const roleId = roleIdSchema.parse(input.roleId);
  const employeeId = employeeIdSchema.parse(input.employeeId);
  const createdBy = employeeIdSchema.parse(input.createdBy);

  const hasPage = await roleHasMyDetailsPage(db, employerId, roleId);
  if (!hasPage) {
    throw new Error(
      "Role does not have My Details (MenuId 5) in TRolePagesMapping. Grant the menu on the role first.",
    );
  }

  await db.$transaction(async (tx) => {
    const { employer } = await findAccessRows(tx, employerId, roleId);

    if (employer == null) {
      await tx.$executeRaw`
        INSERT INTO dbo.TRollWisePageAccess (
            RoleId,
            ActiveFlag,
            InActiveFlag,
            EmployerId,
            CreatedBy,
            CreatedDate,
            ModifiedBy,
            ModifiedDate,
            Tabid,
            Menuid,
            CreationDateUtcTime,
            EmployeeIds
        )
        VALUES (
            ${roleId},
            'Y',
            'Y',
            ${employerId},
            ${createdBy},
            GETDATE(),
            ${createdBy},
            GETDATE(),
            ${ALL_EMPLOYEES_TAB_ID},
            ${MY_DETAILS_MENU_ID},
            GETUTCDATE(),
            ${String(employeeId)}
        )
      `;
      return;
    }

    const nextIds = appendEmployeeId(employer.EmployeeIds, employeeId);
    const bothOff =
      asYn(employer.ActiveFlag) !== "Y" && asYn(employer.InActiveFlag) !== "Y";
    const nextActive = bothOff ? "Y" : (asYn(employer.ActiveFlag) ?? "N");
    const nextInactive = bothOff ? "Y" : (asYn(employer.InActiveFlag) ?? "N");

    if (
      nextIds === (employer.EmployeeIds ?? "") &&
      nextActive === (asYn(employer.ActiveFlag) ?? "N") &&
      nextInactive === (asYn(employer.InActiveFlag) ?? "N")
    ) {
      return;
    }

    await insertHistoryForEmployerRow(tx, employerId, roleId);
    await tx.$executeRaw`
      UPDATE dbo.TRollWisePageAccess
      SET
          ActiveFlag = ${nextActive},
          InActiveFlag = ${nextInactive},
          EmployeeIds = ${nextIds},
          ModifiedBy = ${createdBy},
          ModifiedDate = GETDATE()
      WHERE RoleWisePageId = ${employer.RoleWisePageId}
    `;
  });

  return getAllEmployeesAccess(db, { employerId, roleId, employeeId });
}

export async function revokeAllEmployeesAccess(
  db: HrmsDb,
  input: {
    employerId: number;
    roleId: number;
    employeeId: number;
    createdBy: number;
  },
): Promise<AllEmployeesAccess> {
  const employerId = parseEmployerId(input.employerId);
  const roleId = roleIdSchema.parse(input.roleId);
  const employeeId = employeeIdSchema.parse(input.employeeId);
  const createdBy = employeeIdSchema.parse(input.createdBy);

  await db.$transaction(async (tx) => {
    const { employer } = await findAccessRows(tx, employerId, roleId);
    if (employer == null) {
      return;
    }
    if (!employeeIdInList(employer.EmployeeIds, employeeId)) {
      return;
    }

    const nextIds = removeEmployeeId(employer.EmployeeIds, employeeId);
    await insertHistoryForEmployerRow(tx, employerId, roleId);
    await tx.$executeRaw`
      UPDATE dbo.TRollWisePageAccess
      SET
          EmployeeIds = ${nextIds},
          ModifiedBy = ${createdBy},
          ModifiedDate = GETDATE()
      WHERE RoleWisePageId = ${employer.RoleWisePageId}
    `;
  });

  return getAllEmployeesAccess(db, { employerId, roleId, employeeId });
}
