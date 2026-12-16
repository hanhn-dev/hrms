import { getEmployeeLoginInfo } from "../../employee/login";
import { resolveEmployee } from "../../shared/employee";
import { normalizeScalar } from "../sql";
import type { ReproExtractContext, ReproPackage } from "../types";

export async function extractLoginPackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  if (!ctx.employmentNumber) {
    return {
      feature: "login",
      label: "Login",
      ops: [],
      notes: ["Employment number is required for the login package."],
    };
  }

  const resolved = await resolveEmployee(
    ctx.sourceDb,
    ctx.employerId,
    ctx.employmentNumber,
  );
  if (!resolved) {
    return {
      feature: "login",
      label: "Login",
      ops: [],
      notes: ["Employee not found on source; login package skipped."],
    };
  }

  const { login } = await getEmployeeLoginInfo(
    ctx.sourceDb,
    ctx.employerId,
    ctx.employmentNumber,
  );
  if (!login?.userId) {
    return {
      feature: "login",
      label: "Login",
      ops: [],
      notes: [
        "No TUsers mapping on source. Create or map a user on the Login screen after identity seed.",
      ],
    };
  }

  return {
    feature: "login",
    label: "Login",
    ops: [
      {
        op: "update",
        table: "TUsers",
        naturalKey: {
          Employerid: ctx.employerId,
          UserName: normalizeScalar(login.userName),
        },
        values: {
          IsUserIDLocked: normalizeScalar(login.isUserIdLocked),
          InvalidLoginAttemptCount: normalizeScalar(
            login.invalidLoginAttemptCount,
          ),
          IsActive: normalizeScalar(login.userIsActive),
          IsForceToChangePassword: normalizeScalar(
            login.isForceToChangePassword,
          ),
        },
        note: "Updates login flags on the target user matched by UserName + Employerid.",
      },
    ],
    notes: [
      login.roleName
        ? `Source role is ${login.roleName}; RoleID is not copied (ids differ per env).`
        : "Source user has no role name.",
    ],
  };
}
