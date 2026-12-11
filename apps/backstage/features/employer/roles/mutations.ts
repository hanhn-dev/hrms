"use server";

import { z } from "zod";
import {
  getRoleLocationBuScope,
  grantRolePage,
  normalizeCommaIdList,
  planRolePageGrant,
  previewRolePageRevoke,
  revokeRolePage,
  setRoleLocationBu,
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

const setRoleLocationBuPayloadSchema = z.object({
  action: z.literal("set-role-location-bu"),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  roleId: z.number().int().positive(),
  locationIds: z.string().nullable(),
  businessUnitIds: z.string().nullable(),
});

function scopePreviewRows(
  scope: Awaited<ReturnType<typeof getRoleLocationBuScope>>,
  label: string,
): Array<Record<string, unknown>> {
  if (!scope) {
    return [
      {
        Dataset: label,
        Note: "No TRolePagesMapping rows for this role at this employer.",
      },
    ];
  }
  return [
    {
      Dataset: label,
      RoleId: scope.roleId,
      LocationIds: scope.locationIds ?? "(null — unrestricted)",
      BusinessUnitIds: scope.businessUnitIds ?? "(null — unrestricted)",
      PageRows: scope.pageRowCount,
      MatchingEmployees: scope.matchingEmployeeCount,
      RowsDisagree: scope.rowsDisagree ? "Y" : "N",
    },
  ];
}

export async function previewSetRoleLocationBu(input: {
  employerId: number;
  roleId: number;
  locationIds: string;
  businessUnitIds: string;
}): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note?: string;
}> {
  await requireFeature("employers");
  const env = await getSelectedEnvironment();
  assertWritesEnabled(env);

  const locationIds = normalizeCommaIdList(input.locationIds);
  const businessUnitIds = normalizeCommaIdList(input.businessUnitIds);

  const db = await getHrmsDb();
  const current = await getRoleLocationBuScope(db, input.employerId, input.roleId);

  return {
    token: createConfirmToken({
      action: "set-role-location-bu",
      env,
      employerId: input.employerId,
      roleId: input.roleId,
      locationIds,
      businessUnitIds,
    }),
    preview: [
      ...scopePreviewRows(current, "Current"),
      {
        Dataset: "Proposed",
        RoleId: input.roleId,
        LocationIds: locationIds ?? "(null — unrestricted)",
        BusinessUnitIds: businessUnitIds ?? "(null — unrestricted)",
        PageRows: current?.pageRowCount ?? 0,
        Note: "Stamps every TRolePagesMapping row for this role + employer.",
      },
    ],
    note:
      "Updates LocationIds / BusinessUnitIds on all role page-mapping rows. Empty = unrestricted (FN_LocationBU_*). Not workflow tRoleLocationMapping. Users must re-login.",
  };
}

export async function commitSetRoleLocationBu(
  token: string,
): Promise<{ after: Array<Record<string, unknown>>; note?: string }> {
  await requireFeature("employers");
  const payload = verifyConfirmToken(token, setRoleLocationBuPayloadSchema);
  await assertSameEnvironment(payload.env);
  await assertCommitWritesEnabled(payload.env, {
    action: payload.action,
    employerId: payload.employerId,
    detail: { roleId: payload.roleId },
  });

  const after = await setRoleLocationBu(await getHrmsDb(), {
    employerId: payload.employerId,
    roleId: payload.roleId,
    locationIds: payload.locationIds,
    businessUnitIds: payload.businessUnitIds,
    updatedBy: getAuditUserId(),
  });

  return {
    after: scopePreviewRows(after, "After"),
    note: "Role Location/BU scope updated. Affected users must log out and back in.",
  };
}

const grantRolePagePayloadSchema = z.object({
  action: z.literal("grant-role-page"),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  roleId: z.number().int().positive(),
  menuId: z.number().int().positive(),
});

const revokeRolePagePayloadSchema = z.object({
  action: z.literal("revoke-role-page"),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  roleId: z.number().int().positive(),
  menuId: z.number().int().positive(),
});

export async function previewGrantRolePage(input: {
  employerId: number;
  roleId: number;
  menuId: number;
}): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note?: string;
}> {
  await requireFeature("employers");
  const env = await getSelectedEnvironment();
  assertWritesEnabled(env);
  const plan = await planRolePageGrant(await getHrmsDb(), input);
  return {
    token: createConfirmToken({
      action: "grant-role-page",
      env,
      employerId: input.employerId,
      roleId: input.roleId,
      menuId: input.menuId,
    }),
    preview: plan.pageIds.map((pageId) => ({
      PageId: pageId,
      Change: plan.missingPageIds.includes(pageId) ? "Grant" : "Already granted",
      LocationIds: plan.locationIds ?? "(null — unrestricted)",
      BusinessUnitIds: plan.businessUnitIds ?? "(null — unrestricted)",
    })),
    note: "Grants this page and its parent menus on the selected role. People on that role must sign out and sign in before the left menu changes.",
  };
}

export async function commitGrantRolePage(
  token: string,
): Promise<{ after: Array<Record<string, unknown>>; note?: string }> {
  await requireFeature("employers");
  const payload = verifyConfirmToken(token, grantRolePagePayloadSchema);
  await assertSameEnvironment(payload.env);
  await assertCommitWritesEnabled(payload.env, {
    action: payload.action,
    employerId: payload.employerId,
    detail: { roleId: payload.roleId, menuId: payload.menuId },
  });
  const result = await grantRolePage(await getHrmsDb(), {
    employerId: payload.employerId,
    roleId: payload.roleId,
    menuId: payload.menuId,
    createdBy: getAuditUserId(),
  });
  return {
    after: result.pageIds.map((pageId) => ({
      PageId: pageId,
      Granted: result.insertedPageIds.includes(pageId) ? "Added" : "Already granted",
    })),
    note: "People on this role must sign out and sign in before the left menu changes.",
  };
}

export async function previewRevokeRolePage(input: {
  employerId: number;
  roleId: number;
  menuId: number;
}): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note?: string;
}> {
  await requireFeature("employers");
  const env = await getSelectedEnvironment();
  assertWritesEnabled(env);
  const current = await previewRolePageRevoke(await getHrmsDb(), input);
  return {
    token: createConfirmToken({
      action: "revoke-role-page",
      env,
      employerId: input.employerId,
      roleId: input.roleId,
      menuId: input.menuId,
    }),
    preview: [
      {
        PageId: current.menuId,
        Name: current.menuName,
        Change: "Revoke",
        LocationIds: current.locationIds ?? "(null — unrestricted)",
        BusinessUnitIds: current.businessUnitIds ?? "(null — unrestricted)",
      },
    ],
    note: "Removes this page from the role. Parent grants stay, because other items can still need them. People on that role must sign out and sign in.",
  };
}

export async function commitRevokeRolePage(
  token: string,
): Promise<{ after: Array<Record<string, unknown>>; note?: string }> {
  await requireFeature("employers");
  const payload = verifyConfirmToken(token, revokeRolePagePayloadSchema);
  await assertSameEnvironment(payload.env);
  await assertCommitWritesEnabled(payload.env, {
    action: payload.action,
    employerId: payload.employerId,
    detail: { roleId: payload.roleId, menuId: payload.menuId },
  });
  const result = await revokeRolePage(await getHrmsDb(), {
    employerId: payload.employerId,
    roleId: payload.roleId,
    menuId: payload.menuId,
    updatedBy: getAuditUserId(),
  });
  return {
    after: [{ PageId: result.menuId, Granted: "Removed" }],
    note: "People on this role must sign out and sign in before the left menu changes.",
  };
}
