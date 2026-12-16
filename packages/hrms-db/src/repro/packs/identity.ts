import { resolveEmployee } from "../../shared/employee";
import { normalizeScalar } from "../sql";
import type { ReproExtractContext, ReproPackage, ReproRowOp } from "../types";

/**
 * Identity package uses a sentinel natural-key shape that apply understands:
 * EmploymentNumber + Employerid on a virtual match against TEmployeeInfo.
 */
export async function extractIdentityPackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  const notes: string[] = [];
  const ops: ReproRowOp[] = [];

  if (!ctx.employmentNumber) {
    return {
      feature: "identity",
      label: "Identity",
      ops: [],
      notes: ["Employment number is required for the identity package."],
    };
  }

  const resolved = await resolveEmployee(
    ctx.sourceDb,
    ctx.employerId,
    ctx.employmentNumber,
  );
  if (!resolved) {
    return {
      feature: "identity",
      label: "Identity",
      ops: [],
      notes: [
        `No employee ${ctx.employmentNumber} on source for employer ${ctx.employerId}.`,
      ],
    };
  }

  const profileRows = await ctx.sourceDb.$queryRaw<
    Array<{
      FName: string | null;
      MiddleName: string | null;
      LName: string | null;
      EmailID: string | null;
      IsActive: string | boolean | null;
      Designation: string | null;
      Location: string | null;
    }>
  >`
    SELECT TOP (1)
        Employee.FName,
        Employee.MiddleName,
        Employee.LName,
        Employee.EmailID,
        Employee.IsActive,
        Employee.Designation,
        Employee.Location
    FROM dbo.TEmployee AS Employee
    WHERE Employee.EmployeeId = ${resolved.employeeId}
      AND Employee.Employerid = ${ctx.employerId}
  `;
  const profile = profileRows[0];
  if (profile) {
    ops.push({
      op: "upsert",
      table: "TEmployee",
      naturalKey: {
        Employerid: ctx.employerId,
        EmploymentNumber: ctx.employmentNumber,
      },
      values: {
        FName: normalizeScalar(profile.FName),
        MiddleName: normalizeScalar(profile.MiddleName),
        LName: normalizeScalar(profile.LName),
        EmailID: normalizeScalar(profile.EmailID),
        IsActive: normalizeScalar(profile.IsActive),
        Designation: normalizeScalar(profile.Designation),
        Location: normalizeScalar(profile.Location),
      },
      note: "Matched via TEmployeeInfo.EmploymentNumber on apply.",
    });
  }

  const infoRows = await ctx.sourceDb.$queryRaw<
    Array<{
      EmploymentNumber: string;
      DateOfJoining: Date | string | null;
      ConfirmationDate: Date | string | null;
    }>
  >`
    SELECT TOP (1)
        Info.EmploymentNumber,
        Info.DateOfJoining,
        Info.ConfirmationDate
    FROM dbo.TEmployeeInfo AS Info
    WHERE Info.EmployeeId = ${resolved.employeeId}
  `;
  const info = infoRows[0];
  if (info) {
    ops.push({
      op: "upsert",
      table: "TEmployeeInfo",
      naturalKey: {
        Employerid: ctx.employerId,
        EmploymentNumber: info.EmploymentNumber,
      },
      values: {
        EmploymentNumber: info.EmploymentNumber,
        DateOfJoining: normalizeScalar(info.DateOfJoining),
        ConfirmationDate: normalizeScalar(info.ConfirmationDate),
      },
      note: "EmployeeInfo shell keyed by employment number.",
    });
  }

  notes.push(
    "Identity apply creates a minimal employee shell when missing on the target, or updates profile fields when present. Target employer must already exist.",
  );

  return {
    feature: "identity",
    label: "Identity",
    ops,
    notes,
  };
}
