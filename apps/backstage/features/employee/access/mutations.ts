"use server";

import { z } from "zod";
import {
  allEmployeesAccessPreviewRows,
  assignUserRole,
  getAllEmployeesAccess,
  grantAllEmployeesAccess,
  grantRevokeUserAccess,
  listUserPageRows,
  listUserRolePreview,
  menuIdsForGrant,
  revokeAllEmployeesAccess,
} from "@hrms/db";
import {
  assertCommitWritesEnabled,
  assertWritesEnabled,
  createConfirmToken,
  getAuditUserId,
  requireFeature,
  verifyConfirmToken,
} from "@/shared/auth";
import { assertSameEnvironment, getHrmsDb, getSelectedEnvironment } from "@/shared/db";
import { requireResolvedEmployee } from "@/shared/employee";
import { getEmployeeAccess } from "@/features/employee/access/queries";

const assignRolePayloadSchema = z.object({
  action: z.literal("assign-role"),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  employmentNumber: z.string().min(1),
  userId: z.number().int().positive(),
  roleId: z.number().int().positive(),
});

const grantRevokePayloadSchema = z.object({
  action: z.literal("grant-revoke-user-pages"),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  employmentNumber: z.string().min(1),
  userId: z.number().int().positive(),
  roleId: z.number().int().nullable(),
  mode: z.enum(["GRANT", "REVOKE"]),
  menuIds: z.array(z.number().int().positive()),
  tabRights: z.array(
    z.object({
      menuId: z.number().int().positive(),
      tabId: z.number().int().nonnegative(),
      isEditable: z.enum(["Y", "N"]),
    }),
  ),
});

const grantAllEmployeesPayloadSchema = z.object({
  action: z.literal("grant-all-employees"),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  employmentNumber: z.string().min(1),
  employeeId: z.number().int().positive(),
  roleId: z.number().int().positive(),
});

const revokeAllEmployeesPayloadSchema = z.object({
  action: z.literal("revoke-all-employees"),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  employmentNumber: z.string().min(1),
  employeeId: z.number().int().positive(),
  roleId: z.number().int().positive(),
});

export async function previewAssignRole(input: {
  employerId: number;
  employmentNumber: string;
  roleId: number;
}): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note?: string;
}> {
  await requireFeature("employers");
  const env = await getSelectedEnvironment();
  assertWritesEnabled(env);
  const identity = await requireResolvedEmployee(
    input.employerId,
    input.employmentNumber,
  );
  if (!identity.userId) {
    throw new Error("No TUsers row for this employee.");
  }
  const preview = await listUserRolePreview(await getHrmsDb(), {
    userId: identity.userId,
    employerId: input.employerId,
  });
  return {
    token: createConfirmToken({
      action: "assign-role",
      env,
      employerId: input.employerId,
      employmentNumber: input.employmentNumber,
      userId: identity.userId,
      roleId: input.roleId,
    }),
    preview,
    note: "Sets TUsers.RoleID only. Does not copy role page mappings. User must log out and back in.",
  };
}

export async function commitAssignRole(
  token: string,
): Promise<{ after: Array<Record<string, unknown>>; note?: string }> {
  await requireFeature("employers");
  const payload = verifyConfirmToken(token, assignRolePayloadSchema);
  await assertSameEnvironment(payload.env);
  await assertCommitWritesEnabled(payload.env, {
    action: payload.action,
    employerId: payload.employerId,
  });
  await assignUserRole(await getHrmsDb(), {
    userId: payload.userId,
    employerId: payload.employerId,
    roleId: payload.roleId,
    updatedBy: getAuditUserId(),
  });
  return {
    after: await listUserRolePreview(await getHrmsDb(), {
      userId: payload.userId,
      employerId: payload.employerId,
    }),
    note: "Role assignment does not copy page mappings. User must re-login.",
  };
}

export async function previewGrantRevokeUserPages(input: {
  employerId: number;
  employmentNumber: string;
  mode: "GRANT" | "REVOKE";
  menuIds: number[];
  tabRights: Array<{ menuId: number; tabId: number; isEditable: "Y" | "N" }>;
}): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note?: string;
}> {
  await requireFeature("employers");
  const env = await getSelectedEnvironment();
  assertWritesEnabled(env);
  const identity = await requireResolvedEmployee(
    input.employerId,
    input.employmentNumber,
  );
  if (!identity.userId) {
    throw new Error("No TUsers row for this employee.");
  }
  if (input.menuIds.length === 0 && input.tabRights.length === 0) {
    throw new Error("Select at least one menu or tab.");
  }
  const access = await getEmployeeAccess(input.employerId, input.employmentNumber);
  const menuIds =
    input.mode === "GRANT"
      ? menuIdsForGrant(input.menuIds, access.menus)
      : input.menuIds;
  const preview = await listUserPageRows(await getHrmsDb(), {
    userId: identity.userId,
    employerId: input.employerId,
    menuIds,
  });
  return {
    token: createConfirmToken({
      action: "grant-revoke-user-pages",
      env,
      employerId: input.employerId,
      employmentNumber: input.employmentNumber,
      userId: identity.userId,
      roleId: identity.roleId,
      mode: input.mode,
      menuIds,
      tabRights: input.tabRights,
    }),
    preview:
      preview.length > 0
        ? preview
        : [
            {
              MenuId: menuIds.join(", ") || "(none)",
              Tabs: input.tabRights
                .map((tab) => `${tab.menuId}~${tab.tabId}`)
                .join(", "),
              Note: "No existing user page rows",
            },
          ],
    note:
      input.mode === "GRANT"
        ? "Additive TUSerPagesMapping / TUserTabDetails inserts. Does not call SP_AdminRoleM_InsUserPageMap."
        : "Deletes matching TUSerPagesMapping and selected TUserTabDetails rows. Revoking a menu also removes that menu's user tabs.",
  };
}

export async function commitGrantRevokeUserPages(
  token: string,
): Promise<{ after: Array<Record<string, unknown>>; note?: string }> {
  await requireFeature("employers");
  const payload = verifyConfirmToken(token, grantRevokePayloadSchema);
  await assertSameEnvironment(payload.env);
  await assertCommitWritesEnabled(payload.env, {
    action: payload.action,
    employerId: payload.employerId,
  });
  await grantRevokeUserAccess(await getHrmsDb(), {
    userId: payload.userId,
    employerId: payload.employerId,
    roleId: payload.roleId,
    createdBy: getAuditUserId(),
    mode: payload.mode,
    menuIds: payload.menuIds,
    tabs: payload.tabRights,
  });
  return {
    after: await listUserPageRows(await getHrmsDb(), {
      userId: payload.userId,
      employerId: payload.employerId,
      menuIds: payload.menuIds,
    }),
    note: "User must log out and back in (Session[HRMS_MENU]).",
  };
}

export async function previewGrantAllEmployees(input: {
  employerId: number;
  employmentNumber: string;
}): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note?: string;
}> {
  await requireFeature("employers");
  const env = await getSelectedEnvironment();
  assertWritesEnabled(env);
  const identity = await requireResolvedEmployee(
    input.employerId,
    input.employmentNumber,
  );
  if (identity.roleId == null) {
    throw new Error("Employee has no role. Assign a role first.");
  }
  const access = await getAllEmployeesAccess(await getHrmsDb(), {
    employerId: input.employerId,
    roleId: identity.roleId,
    employeeId: identity.employeeId,
  });
  if (!access.roleHasMyDetailsPage) {
    throw new Error(
      "Role does not have My Details (MenuId 5) in TRolePagesMapping. Grant the menu on the role first.",
    );
  }
  return {
    token: createConfirmToken({
      action: "grant-all-employees",
      env,
      employerId: input.employerId,
      employmentNumber: input.employmentNumber,
      employeeId: identity.employeeId,
      roleId: identity.roleId,
    }),
    preview: allEmployeesAccessPreviewRows(access),
    note:
      "Adds this EmployeeId to TRollWisePageAccess for My Details tab 59 (Employee Summary / All Employees). Shared role row — only this id is appended. Sets Active and Inactive to Y when both are N. User must log out and back in.",
  };
}

export async function commitGrantAllEmployees(
  token: string,
): Promise<{ after: Array<Record<string, unknown>>; note?: string }> {
  await requireFeature("employers");
  const payload = verifyConfirmToken(token, grantAllEmployeesPayloadSchema);
  await assertSameEnvironment(payload.env);
  await assertCommitWritesEnabled(payload.env, {
    action: payload.action,
    employerId: payload.employerId,
  });
  const after = await grantAllEmployeesAccess(await getHrmsDb(), {
    employerId: payload.employerId,
    roleId: payload.roleId,
    employeeId: payload.employeeId,
    createdBy: getAuditUserId(),
  });
  return {
    after: allEmployeesAccessPreviewRows(after),
    note: "All Employees access updated. User must log out and back in.",
  };
}

export async function previewRevokeAllEmployees(input: {
  employerId: number;
  employmentNumber: string;
}): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note?: string;
}> {
  await requireFeature("employers");
  const env = await getSelectedEnvironment();
  assertWritesEnabled(env);
  const identity = await requireResolvedEmployee(
    input.employerId,
    input.employmentNumber,
  );
  if (identity.roleId == null) {
    throw new Error("Employee has no role.");
  }
  const access = await getAllEmployeesAccess(await getHrmsDb(), {
    employerId: input.employerId,
    roleId: identity.roleId,
    employeeId: identity.employeeId,
  });
  if (!access.employeeListed) {
    throw new Error(
      "This employee is not listed on the role’s All Employees (tab 59) row.",
    );
  }
  return {
    token: createConfirmToken({
      action: "revoke-all-employees",
      env,
      employerId: input.employerId,
      employmentNumber: input.employmentNumber,
      employeeId: identity.employeeId,
      roleId: identity.roleId,
    }),
    preview: allEmployeesAccessPreviewRows(access),
    note:
      "Removes this EmployeeId from the employer-scoped TRollWisePageAccess EmployeeIds list for tab 59. Does not delete the role row or change Active/Inactive flags. User must log out and back in.",
  };
}

export async function commitRevokeAllEmployees(
  token: string,
): Promise<{ after: Array<Record<string, unknown>>; note?: string }> {
  await requireFeature("employers");
  const payload = verifyConfirmToken(token, revokeAllEmployeesPayloadSchema);
  await assertSameEnvironment(payload.env);
  await assertCommitWritesEnabled(payload.env, {
    action: payload.action,
    employerId: payload.employerId,
  });
  const after = await revokeAllEmployeesAccess(await getHrmsDb(), {
    employerId: payload.employerId,
    roleId: payload.roleId,
    employeeId: payload.employeeId,
    createdBy: getAuditUserId(),
  });
  return {
    after: allEmployeesAccessPreviewRows(after),
    note: "All Employees access revoked for this employee. User must log out and back in.",
  };
}
