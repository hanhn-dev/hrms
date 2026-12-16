import { resolveEmployee } from "../../shared/employee";
import { normalizeScalar } from "../sql";
import type { ReproExtractContext, ReproPackage } from "../types";

export async function extractAccessPackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  if (!ctx.employmentNumber) {
    return {
      feature: "access",
      label: "Access",
      ops: [],
      notes: ["Employment number is required for the access package."],
    };
  }

  const resolved = await resolveEmployee(
    ctx.sourceDb,
    ctx.employerId,
    ctx.employmentNumber,
  );
  if (!resolved?.userId || !resolved.roleName) {
    return {
      feature: "access",
      label: "Access",
      ops: [],
      notes: [
        "No role-mapped user on source. Seed identity/login first, then grant roles on the Access or Roles screen.",
      ],
    };
  }

  const userRows = await ctx.sourceDb.$queryRaw<
    Array<{ UserName: string | null }>
  >`
    SELECT TOP (1) Users.UserName
    FROM dbo.TUsers AS Users
    WHERE Users.UserID = ${resolved.userId}
      AND Users.Employerid = ${ctx.employerId}
  `;
  const userName = userRows[0]?.UserName ?? null;
  if (!userName) {
    return {
      feature: "access",
      label: "Access",
      ops: [],
      notes: ["Source user has no UserName; cannot match on target."],
    };
  }

  return {
    feature: "access",
    label: "Access",
    ops: [
      {
        op: "update",
        table: "TUsers",
        naturalKey: {
          Employerid: ctx.employerId,
          UserName: normalizeScalar(userName),
        },
        values: {
          _TargetRoleName: resolved.roleName,
        },
        note: `Set RoleID to the target role named "${resolved.roleName}".`,
      },
    ],
    notes: [
      `Source role "${resolved.roleName}" is matched by RoleName on the target employer (RoleID differs per env).`,
      "Page grant rows (TRolePagesMapping / TRollWisePageAccess) are not copied in v1 — use Roles / Access screens if grants diverge.",
    ],
  };
}
