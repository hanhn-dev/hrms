import { Prisma } from "../generated/prisma/client";
import type { HrmsDb } from "../shared/client";
import { resolveEmployee } from "../shared/employee";
import { previewReproPackages } from "./preview";
import {
  assertWritableTable,
  scalarToSql,
  sqlIdent,
  whereFromNaturalKey,
} from "./sql";
import type {
  ReproPackage,
  ReproPreviewOp,
  ReproPreviewResult,
  ReproScalar,
} from "./types";

type Tx = Parameters<Parameters<HrmsDb["$transaction"]>[0]>[0];

function stripInternal(
  values: Record<string, ReproScalar>,
): Record<string, ReproScalar> {
  const out: Record<string, ReproScalar> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!key.startsWith("_")) {
      out[key] = value;
    }
  }
  return out;
}

async function ensureIdentityShell(
  tx: Tx,
  employerId: number,
  employmentNumber: string,
  employeeValues: Record<string, ReproScalar>,
  infoValues: Record<string, ReproScalar>,
): Promise<number> {
  const existing = await resolveEmployee(tx as HrmsDb, employerId, employmentNumber);
  if (existing) {
    const empSet = Object.entries(stripInternal(employeeValues));
    if (empSet.length > 0) {
      const assignments = empSet.map(
        ([column, value]) =>
          Prisma.sql`${sqlIdent(column)} = ${scalarToSql(value)}`,
      );
      await tx.$executeRaw`
        UPDATE dbo.TEmployee
        SET ${Prisma.join(assignments, ", ")}
        WHERE EmployeeId = ${existing.employeeId}
          AND Employerid = ${employerId}
      `;
    }
    const infoSet = Object.entries(stripInternal(infoValues)).filter(
      ([column]) => column !== "EmploymentNumber",
    );
    if (infoSet.length > 0) {
      const assignments = infoSet.map(
        ([column, value]) =>
          Prisma.sql`${sqlIdent(column)} = ${scalarToSql(value)}`,
      );
      await tx.$executeRaw`
        UPDATE dbo.TEmployeeInfo
        SET ${Prisma.join(assignments, ", ")}
        WHERE EmployeeId = ${existing.employeeId}
      `;
    }
    return existing.employeeId;
  }

  const insertCols = ["Employerid", "FName", "MiddleName", "LName", "EmailID", "IsActive", "Designation", "Location"];
  const insertValues: ReproScalar[] = [
    employerId,
    employeeValues.FName ?? null,
    employeeValues.MiddleName ?? null,
    employeeValues.LName ?? null,
    employeeValues.EmailID ?? null,
    employeeValues.IsActive ?? "Y",
    employeeValues.Designation ?? null,
    employeeValues.Location ?? null,
  ];
  await tx.$executeRaw`
    INSERT INTO dbo.TEmployee (${Prisma.join(
      insertCols.map((c) => sqlIdent(c)),
      ", ",
    )})
    VALUES (${Prisma.join(
      insertValues.map((v) => scalarToSql(v)),
      ", ",
    )})
  `;
  const idRows = await tx.$queryRaw<Array<{ EmployeeId: number }>>`
    SELECT TOP (1) Employee.EmployeeId
    FROM dbo.TEmployee AS Employee
    WHERE Employee.Employerid = ${employerId}
      AND Employee.EmailID = ${employeeValues.EmailID ?? null}
    ORDER BY Employee.EmployeeId DESC
  `;
  let employeeId = idRows[0]?.EmployeeId;
  if (employeeId == null) {
    const fallback = await tx.$queryRaw<Array<{ EmployeeId: number }>>`
      SELECT TOP (1) Employee.EmployeeId
      FROM dbo.TEmployee AS Employee
      WHERE Employee.Employerid = ${employerId}
        AND Employee.FName = ${employeeValues.FName ?? null}
        AND Employee.LName = ${employeeValues.LName ?? null}
      ORDER BY Employee.EmployeeId DESC
    `;
    employeeId = fallback[0]?.EmployeeId;
  }
  if (employeeId == null) {
    throw new Error("Failed to resolve inserted TEmployee id.");
  }

  await tx.$executeRaw`
    INSERT INTO dbo.TEmployeeInfo (
      EmployeeId,
      EmploymentNumber,
      DateOfJoining,
      ConfirmationDate
    )
    VALUES (
      ${employeeId},
      ${employmentNumber},
      ${scalarToSql(infoValues.DateOfJoining ?? null)},
      ${scalarToSql(infoValues.ConfirmationDate ?? null)}
    )
  `;
  return employeeId;
}

async function applyPreviewOp(
  tx: Tx,
  employerId: number,
  employmentNumber: string | null,
  op: ReproPreviewOp,
): Promise<void> {
  if (op.status === "skip" || op.status === "blocked" || op.status === "missing-target") {
    return;
  }

  assertWritableTable(op.table);
  const values = stripInternal(op.after);

  if (op.table === "TEmployee" || op.table === "TEmployeeInfo") {
    // Handled in batch by ensureIdentityShell from paired ops.
    return;
  }

  if (op.table === "tLeaveBalance") {
    if (!employmentNumber) {
      throw new Error("Employment number required for leave apply.");
    }
    const resolved = await resolveEmployee(tx as HrmsDb, employerId, employmentNumber);
    if (!resolved) {
      throw new Error("Target employee missing for leave apply.");
    }
    const leaveType = String(values.leavetype ?? op.naturalKey.leavetype);
    if (op.status === "insert") {
      await tx.$executeRaw`
        INSERT INTO dbo.tLeaveBalance (empid, Employerid, leavetype, balancedays)
        VALUES (
          ${resolved.employeeId},
          ${employerId},
          ${leaveType},
          ${scalarToSql(values.balancedays ?? null)}
        )
      `;
      return;
    }
    await tx.$executeRaw`
      UPDATE dbo.tLeaveBalance
      SET balancedays = ${scalarToSql(values.balancedays ?? null)}
      WHERE empid = ${resolved.employeeId}
        AND Employerid = ${employerId}
        AND leavetype = ${leaveType}
    `;
    return;
  }

  if (op.table === "TUsers" && op.values._TargetRoleName != null) {
    const roleName = String(op.values._TargetRoleName);
    const roleRows = await tx.$queryRaw<Array<{ RoleID: number }>>`
      SELECT TOP (1) Roles.RoleID
      FROM dbo.TRoles AS Roles
      WHERE Roles.Employerid = ${employerId}
        AND Roles.RoleName = ${roleName}
    `;
    const roleId = roleRows[0]?.RoleID;
    if (roleId == null) {
      throw new Error(`Role ${roleName} not found on target.`);
    }
    await tx.$executeRaw`
      UPDATE dbo.TUsers
      SET RoleID = ${roleId}
      WHERE Employerid = ${employerId}
        AND UserName = ${String(op.naturalKey.UserName)}
    `;
    return;
  }

  if (op.table === "TEmployeeDetail_Fields" && "Section" in op.naturalKey) {
    const assignments = Object.entries(values).map(
      ([column, value]) =>
        Prisma.sql`${sqlIdent(column)} = ${scalarToSql(value)}`,
    );
    if (assignments.length === 0) {
      return;
    }
    await tx.$executeRaw`
      UPDATE Fields
      SET ${Prisma.join(assignments, ", ")}
      FROM dbo.TEmployeeDetail_Fields AS Fields
      INNER JOIN dbo.TEmployeeDetail_Section AS Section
        ON Section.SectionID = Fields.SectionID
      WHERE Fields.EmployerId = ${employerId}
        AND ISNULL(Fields.IsDeleted, 0) = 0
        AND Section.Section = ${String(op.naturalKey.Section)}
        AND Fields.FieldName = ${String(op.naturalKey.FieldName)}
    `;
    return;
  }

  if (op.status === "update") {
    const lookupKey: Record<string, ReproScalar> = {};
    for (const [key, value] of Object.entries(op.naturalKey)) {
      if (key === "EmploymentNumber" || key === "Section") {
        continue;
      }
      lookupKey[key] = value;
    }
    const assignments = Object.entries(values).map(
      ([column, value]) =>
        Prisma.sql`${sqlIdent(column)} = ${scalarToSql(value)}`,
    );
    if (assignments.length === 0) {
      return;
    }
    await tx.$executeRaw`
      UPDATE dbo.${sqlIdent(op.table)}
      SET ${Prisma.join(assignments, ", ")}
      WHERE ${whereFromNaturalKey(lookupKey)}
    `;
    return;
  }

  if (op.status === "insert") {
    const columns = Object.keys(values);
    if (columns.length === 0) {
      return;
    }
    await tx.$executeRaw`
      INSERT INTO dbo.${sqlIdent(op.table)} (
        ${Prisma.join(
          columns.map((c) => sqlIdent(c)),
          ", ",
        )}
      )
      VALUES (
        ${Prisma.join(
          columns.map((c) => scalarToSql(values[c] ?? null)),
          ", ",
        )}
      )
    `;
  }
}

export async function applyReproPackages(input: {
  targetDb: HrmsDb;
  employerId: number;
  employmentNumber: string | null;
  sourceEnv: string;
  targetEnv: string;
  packages: ReproPackage[];
}): Promise<{
  preview: ReproPreviewResult;
  applied: number;
  skipped: number;
}> {
  const preview = await previewReproPackages(input);
  const actionable = preview.ops.filter(
    (op) => op.status === "insert" || op.status === "update",
  );

  await input.targetDb.$transaction(async (tx) => {
    const identityEmployee = preview.ops.find(
      (op) => op.feature === "identity" && op.table === "TEmployee",
    );
    const identityInfo = preview.ops.find(
      (op) => op.feature === "identity" && op.table === "TEmployeeInfo",
    );
    if (
      input.employmentNumber &&
      identityEmployee &&
      (identityEmployee.status === "insert" || identityEmployee.status === "update")
    ) {
      await ensureIdentityShell(
        tx,
        input.employerId,
        input.employmentNumber,
        identityEmployee.after,
        identityInfo?.after ?? { EmploymentNumber: input.employmentNumber },
      );
    }

    for (const op of actionable) {
      if (op.table === "TEmployee" || op.table === "TEmployeeInfo") {
        continue;
      }
      await applyPreviewOp(tx, input.employerId, input.employmentNumber, op);
    }
  });

  return {
    preview,
    applied: actionable.length,
    skipped:
      preview.counts.skip +
      preview.counts.blocked +
      preview.counts.missingTarget,
  };
}
