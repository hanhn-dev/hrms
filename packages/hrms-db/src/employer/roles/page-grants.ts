import { Prisma } from "../../generated/prisma/client";
import type { HrmsDb } from "../../shared/client";
import { menuIdSchema, parseEmployerId, roleIdSchema } from "../../shared/ids";
import {
  likeContains,
  pageQuery,
  searchText,
  totalCountOf,
  type PageResult,
} from "../../shared/page.ts";

export type GrantableRoleMenu = {
  menuId: number;
  menuName: string | null;
  isActive: boolean;
  alreadyGranted: boolean;
};

export type RolePageGrantPlan = {
  employerId: number;
  roleId: number;
  menuId: number;
  pageIds: number[];
  missingPageIds: number[];
  locationIds: string | null;
  businessUnitIds: string | null;
};

export type RolePageGrantResult = {
  roleId: number;
  employerId: number;
  menuId: number;
  pageIds: number[];
  insertedPageIds: number[];
};

type Tx = Parameters<Parameters<HrmsDb["$transaction"]>[0]>[0];

export function requireRoleGrantMenuId(menuId: number | null | undefined): number {
  if (menuId == null || !Number.isInteger(menuId) || menuId <= 1) {
    throw new Error("Select a menu item.");
  }
  return menuIdSchema.parse(menuId);
}

export function menuIdsIncludingParents(
  menuId: number,
  parentByMenuId: ReadonlyMap<number, number | null>,
): number[] {
  const selected = requireRoleGrantMenuId(menuId);
  if (!parentByMenuId.has(selected)) {
    throw new Error(`Menu ${selected} is not on this organization's menu.`);
  }
  const ids = new Set<number>([selected]);
  const seen = new Set<number>([selected]);
  let current = parentByMenuId.get(selected) ?? null;
  while (current != null && current !== 1 && current !== selected && !seen.has(current)) {
    seen.add(current);
    if (!parentByMenuId.has(current)) {
      break;
    }
    ids.add(current);
    current = parentByMenuId.get(current) ?? null;
  }
  return [...ids].sort((left, right) => left - right);
}

export function missingRoleGrantPageIds(
  menuIds: readonly number[],
  alreadyGranted: ReadonlySet<number>,
): number[] {
  return menuIds.filter((menuId) => !alreadyGranted.has(menuId));
}

export async function listGrantableRoleMenus(
  db: HrmsDb,
  employerId: number,
  roleId: number,
  filters: { page?: number | null; pageSize?: number | null; q?: string | null } = {},
): Promise<PageResult<GrantableRoleMenu>> {
  const tenantId = parseEmployerId(employerId);
  const parsedRoleId = roleIdSchema.parse(roleId);
  const paging = pageQuery(filters.page, filters.pageSize);
  const q = searchText(filters.q);
  const pattern = q == null ? null : likeContains(q);
  const nameFilter =
    q == null
      ? Prisma.empty
      : Prisma.sql`AND (
          Menu.MenuName LIKE ${pattern}
          OR CONVERT(NVARCHAR(20), Menu.MenuId) LIKE ${pattern}
        )`;
  const rows = await db.$queryRaw<
    Array<{
      MenuId: number;
      MenuName: string | null;
      ISActive: boolean | number | null;
      AlreadyGranted: boolean | number | null;
      TotalCount: number | bigint | null;
    }>
  >`
    SELECT
        Menu.MenuId,
        MAX(Menu.MenuName) AS MenuName,
        MAX(CAST(Menu.ISActive AS INT)) AS ISActive,
        MAX(CASE WHEN RolePages.PageId IS NULL THEN 0 ELSE 1 END) AS AlreadyGranted,
        COUNT(*) OVER() AS TotalCount
    FROM dbo.tMenuDetails AS Menu
    INNER JOIN dbo.TMenuHierarchy AS Hierarchy
        ON Hierarchy.MenuId = Menu.MenuId
        AND Hierarchy.Employerid = Menu.Employerid
    LEFT JOIN dbo.TRolePagesMapping AS RolePages
        ON RolePages.PageId = Menu.MenuId
        AND RolePages.RoleID = ${parsedRoleId}
        AND RolePages.Employerid = ${tenantId}
    WHERE Menu.Employerid = ${tenantId}
        AND Menu.MenuId > 1
        ${nameFilter}
    GROUP BY Menu.MenuId
    ORDER BY MAX(Menu.MenuName), Menu.MenuId
    OFFSET ${paging.offset} ROWS FETCH NEXT ${paging.pageSize} ROWS ONLY
  `;
  return {
    rows: rows.map((row) => ({
      menuId: row.MenuId,
      menuName: row.MenuName,
      isActive: row.ISActive === true || row.ISActive === 1,
      alreadyGranted: row.AlreadyGranted === true || row.AlreadyGranted === 1,
    })),
    totalCount: totalCountOf(rows[0]?.TotalCount),
    page: paging.page,
    pageSize: paging.pageSize,
  };
}

export async function planRolePageGrant(
  db: HrmsDb,
  input: { employerId: number; roleId: number; menuId: number },
): Promise<RolePageGrantPlan> {
  const employerId = parseEmployerId(input.employerId);
  const roleId = roleIdSchema.parse(input.roleId);
  const menuId = requireRoleGrantMenuId(input.menuId);
  await assertRoleUsable(db, employerId, roleId);
  const parentByMenuId = await loadEmployerMenuParents(db, employerId);
  if (parentByMenuId.size === 0) {
    throw new Error("Save a menu for this organization first.");
  }
  const pageIds = menuIdsIncludingParents(menuId, parentByMenuId);
  const granted = await loadGrantedPageIds(db, employerId, roleId, pageIds);
  const scope = await loadRoleGrantScope(db, employerId, roleId);
  return {
    employerId,
    roleId,
    menuId,
    pageIds,
    missingPageIds: missingRoleGrantPageIds(pageIds, granted),
    locationIds: scope.locationIds,
    businessUnitIds: scope.businessUnitIds,
  };
}

export async function grantRolePage(
  db: HrmsDb,
  input: { employerId: number; roleId: number; menuId: number; createdBy: number },
): Promise<RolePageGrantResult> {
  const plan = await planRolePageGrant(db, input);
  if (plan.missingPageIds.length > 0) {
    await db.$transaction(async (tx) => {
      for (const pageId of plan.missingPageIds) {
        await tx.$executeRaw`
          INSERT INTO dbo.TRolePagesMapping (
              RoleID, PageId, CreatedBy, CreationDate, Employerid, CreationDateUtcTime,
              LocationIds, BusinessUnitIds
          )
          SELECT
              ${plan.roleId}, ${pageId}, ${input.createdBy}, GETDATE(), ${plan.employerId}, GETUTCDATE(),
              ${plan.locationIds}, ${plan.businessUnitIds}
          WHERE NOT EXISTS (
              SELECT 1
              FROM dbo.TRolePagesMapping AS RolePages
              WHERE RolePages.RoleID = ${plan.roleId}
                  AND RolePages.PageId = ${pageId}
                  AND RolePages.Employerid = ${plan.employerId}
          )
        `;
      }
      const transId = await nextRolePageHistoryTransId(tx, plan.employerId);
      await tx.$executeRaw`
        INSERT INTO dbo.TRolePagesMappingHistory (
            Transid, RoleID, PageId, ModifiedBy, ModifyDate, Employerid, ModifyDateUtcTime,
            LocationIds, BusinessUnitIds
        )
        SELECT
            ${transId},
            RolePages.RoleID,
            RolePages.PageId,
            ${input.createdBy},
            GETDATE(),
            RolePages.Employerid,
            GETUTCDATE(),
            RolePages.LocationIds,
            RolePages.BusinessUnitIds
        FROM dbo.TRolePagesMapping AS RolePages
        WHERE RolePages.RoleID = ${plan.roleId}
            AND RolePages.Employerid = ${plan.employerId}
            AND RolePages.PageId IN (${Prisma.join(plan.missingPageIds)})
      `;
    });
  }
  return {
    roleId: plan.roleId,
    employerId: plan.employerId,
    menuId: plan.menuId,
    pageIds: plan.pageIds,
    insertedPageIds: plan.missingPageIds,
  };
}

export async function previewRolePageRevoke(
  db: HrmsDb,
  input: { employerId: number; roleId: number; menuId: number },
): Promise<{
  employerId: number;
  roleId: number;
  menuId: number;
  menuName: string | null;
  locationIds: string | null;
  businessUnitIds: string | null;
}> {
  const employerId = parseEmployerId(input.employerId);
  const roleId = roleIdSchema.parse(input.roleId);
  const menuId = requireRoleGrantMenuId(input.menuId);
  await assertRoleUsable(db, employerId, roleId);
  const rows = await db.$queryRaw<
    Array<{
      MenuName: string | null;
      LocationIds: string | null;
      BusinessUnitIds: string | null;
    }>
  >`
    SELECT TOP (1)
        Menu.MenuName,
        RolePages.LocationIds,
        RolePages.BusinessUnitIds
    FROM dbo.TRolePagesMapping AS RolePages
    LEFT JOIN dbo.tMenuDetails AS Menu
        ON Menu.MenuId = RolePages.PageId
        AND Menu.Employerid = RolePages.Employerid
    WHERE RolePages.RoleID = ${roleId}
        AND RolePages.Employerid = ${employerId}
        AND RolePages.PageId = ${menuId}
  `;
  const row = rows[0];
  if (!row) {
    throw new Error("That page is not granted to this role.");
  }
  return {
    employerId,
    roleId,
    menuId,
    menuName: row.MenuName,
    locationIds: row.LocationIds,
    businessUnitIds: row.BusinessUnitIds,
  };
}

export async function revokeRolePage(
  db: HrmsDb,
  input: { employerId: number; roleId: number; menuId: number; updatedBy: number },
): Promise<{ roleId: number; employerId: number; menuId: number }> {
  const current = await previewRolePageRevoke(db, input);
  await db.$transaction(async (tx) => {
    const transId = await nextRolePageHistoryTransId(tx, current.employerId);
    await tx.$executeRaw`
      INSERT INTO dbo.TRolePagesMappingHistory (
          Transid, RoleID, PageId, ModifiedBy, ModifyDate, Employerid, ModifyDateUtcTime,
          LocationIds, BusinessUnitIds
      )
      SELECT
          ${transId},
          RolePages.RoleID,
          RolePages.PageId,
          ${input.updatedBy},
          GETDATE(),
          RolePages.Employerid,
          GETUTCDATE(),
          RolePages.LocationIds,
          RolePages.BusinessUnitIds
      FROM dbo.TRolePagesMapping AS RolePages
      WHERE RolePages.RoleID = ${current.roleId}
          AND RolePages.Employerid = ${current.employerId}
          AND RolePages.PageId = ${current.menuId}
    `;
    await tx.$executeRaw`
      DELETE RolePages
      FROM dbo.TRolePagesMapping AS RolePages
      WHERE RolePages.RoleID = ${current.roleId}
          AND RolePages.Employerid = ${current.employerId}
          AND RolePages.PageId = ${current.menuId}
    `;
  });
  return {
    roleId: current.roleId,
    employerId: current.employerId,
    menuId: current.menuId,
  };
}

async function assertRoleUsable(db: HrmsDb, employerId: number, roleId: number): Promise<void> {
  const rows = await db.$queryRaw<Array<{ RoleID: number }>>`
    SELECT TOP (1) Roles.RoleID
    FROM dbo.TRoles AS Roles
    WHERE Roles.RoleID = ${roleId}
        AND (
            (Roles.IsDefault = 1 AND (Roles.Employerid = 0 OR Roles.Employerid = ${employerId}))
            OR (Roles.IsDefault = 0 AND Roles.Employerid = ${employerId})
        )
  `;
  if (!rows[0]) {
    throw new Error("That role is not available for this organization.");
  }
}

async function loadEmployerMenuParents(
  db: HrmsDb,
  employerId: number,
): Promise<Map<number, number | null>> {
  const rows = await db.$queryRaw<Array<{ MenuId: number; ParentMenuId: number | null }>>`
    SELECT Hierarchy.MenuId, Hierarchy.ParentMenuId
    FROM dbo.TMenuHierarchy AS Hierarchy
    INNER JOIN dbo.tMenuDetails AS Menu
        ON Menu.MenuId = Hierarchy.MenuId
        AND Menu.Employerid = Hierarchy.Employerid
    WHERE Hierarchy.Employerid = ${employerId}
        AND Hierarchy.MenuId > 1
  `;
  const parents = new Map<number, number | null>();
  for (const row of rows) {
    parents.set(row.MenuId, row.ParentMenuId);
  }
  return parents;
}

async function loadGrantedPageIds(
  db: HrmsDb,
  employerId: number,
  roleId: number,
  pageIds: number[],
): Promise<Set<number>> {
  if (pageIds.length === 0) {
    return new Set();
  }
  const rows = await db.$queryRaw<Array<{ PageId: number }>>`
    SELECT RolePages.PageId
    FROM dbo.TRolePagesMapping AS RolePages
    WHERE RolePages.RoleID = ${roleId}
        AND RolePages.Employerid = ${employerId}
        AND RolePages.PageId IN (${Prisma.join(pageIds)})
  `;
  return new Set(rows.map((row) => row.PageId));
}

async function loadRoleGrantScope(
  db: HrmsDb,
  employerId: number,
  roleId: number,
): Promise<{ locationIds: string | null; businessUnitIds: string | null }> {
  const rows = await db.$queryRaw<
    Array<{ LocationIds: string | null; BusinessUnitIds: string | null }>
  >`
    SELECT TOP (1)
        RolePages.LocationIds,
        RolePages.BusinessUnitIds
    FROM dbo.TRolePagesMapping AS RolePages
    WHERE RolePages.RoleID = ${roleId}
        AND RolePages.Employerid = ${employerId}
    ORDER BY RolePages.TransId
  `;
  return {
    locationIds: rows[0]?.LocationIds ?? null,
    businessUnitIds: rows[0]?.BusinessUnitIds ?? null,
  };
}

async function nextRolePageHistoryTransId(tx: Tx, employerId: number): Promise<number> {
  const rows = await tx.$queryRaw<Array<{ NextTransId: number }>>`
    SELECT ISNULL(MAX(RolePageHistory.Transid), 0) + 1 AS NextTransId
    FROM dbo.TRolePagesMappingHistory AS RolePageHistory
    WHERE RolePageHistory.Employerid = ${employerId}
  `;
  return Number(rows[0]?.NextTransId ?? 1);
}
