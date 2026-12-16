import type { HrmsDb } from "../shared/client";
import { resolveEmployee } from "../shared/employee";
import {
  assertWritableTable,
  findRowByNaturalKey,
  normalizeScalar,
  valuesEqual,
} from "./sql";
import type {
  ReproPackage,
  ReproPreviewOp,
  ReproPreviewResult,
  ReproRowOp,
  ReproScalar,
} from "./types";

async function employerExists(db: HrmsDb, employerId: number): Promise<boolean> {
  const rows = await db.$queryRaw<Array<{ Employerid: number }>>`
    SELECT TOP (1) Employer.Employerid
    FROM dbo.TEmployerDetails AS Employer
    WHERE Employer.Employerid = ${employerId}
  `;
  return rows.length > 0;
}

async function resolveTargetEmployeeId(
  db: HrmsDb,
  employerId: number,
  employmentNumber: string | null,
): Promise<number | null> {
  if (!employmentNumber) {
    return null;
  }
  const resolved = await resolveEmployee(db, employerId, employmentNumber);
  return resolved?.employeeId ?? null;
}

function stripInternalValues(
  values: Record<string, ReproScalar>,
): Record<string, ReproScalar> {
  const out: Record<string, ReproScalar> = {};
  for (const [key, value] of Object.entries(values)) {
    if (key.startsWith("_")) {
      continue;
    }
    out[key] = value;
  }
  return out;
}

async function previewOneOp(input: {
  targetDb: HrmsDb;
  employerId: number;
  employmentNumber: string | null;
  targetEmployeeId: number | null;
  feature: ReproPackage["feature"];
  op: ReproRowOp;
}): Promise<ReproPreviewOp> {
  const { op, feature } = input;
  const after = stripInternalValues(op.values);

  try {
    assertWritableTable(op.table);
  } catch (error) {
    return {
      ...op,
      feature,
      status: "blocked",
      before: null,
      after,
      reason: error instanceof Error ? error.message : "Table not writable.",
    };
  }

  if (op.table === "TEmployee" || op.table === "TEmployeeInfo") {
    if (!input.employmentNumber) {
      return {
        ...op,
        feature,
        status: "blocked",
        before: null,
        after,
        reason: "Employment number required.",
      };
    }
    if (input.targetEmployeeId == null) {
      return {
        ...op,
        feature,
        status: "insert",
        before: null,
        after,
        reason: "Employee shell missing on target; will insert.",
      };
    }
    if (op.table === "TEmployee") {
      const before = await findRowByNaturalKey(
        input.targetDb,
        "TEmployee",
        { EmployeeId: input.targetEmployeeId, Employerid: input.employerId },
        Object.keys(after),
      );
      return diffPreview(op, feature, before, after);
    }
    const before = await findRowByNaturalKey(
      input.targetDb,
      "TEmployeeInfo",
      { EmployeeId: input.targetEmployeeId },
      Object.keys(after),
    );
    return diffPreview(op, feature, before, after);
  }

  if (op.table === "tLeaveBalance") {
    if (input.targetEmployeeId == null) {
      return {
        ...op,
        feature,
        status: "missing-target",
        before: null,
        after,
        reason: "Target employee missing; seed identity first.",
      };
    }
    const leaveType = after.leavetype ?? op.naturalKey.leavetype ?? null;
    const before = await findRowByNaturalKey(
      input.targetDb,
      "tLeaveBalance",
      {
        Employerid: input.employerId,
        empid: input.targetEmployeeId,
        leavetype: leaveType,
      },
      ["balancedays", "leavetype", "Employerid", "empid"],
    );
    if (!before) {
      return {
        ...op,
        feature,
        status: "insert",
        before: null,
        after: { ...after, empid: input.targetEmployeeId },
      };
    }
    return diffPreview(op, feature, before, {
      ...after,
      empid: input.targetEmployeeId,
    });
  }

  if (op.table === "TUsers" && "_TargetRoleName" in op.values) {
    const userName = op.naturalKey.UserName ?? null;
    const before = await findRowByNaturalKey(
      input.targetDb,
      "TUsers",
      { Employerid: input.employerId, UserName: userName },
      ["RoleID", "UserName", "Employerid"],
    );
    if (!before) {
      return {
        ...op,
        feature,
        status: "missing-target",
        before: null,
        after,
        reason: "Target user not found by UserName.",
      };
    }
    const roleRows = await input.targetDb.$queryRaw<
      Array<{ RoleID: number }>
    >`
      SELECT TOP (1) Roles.RoleID
      FROM dbo.TRoles AS Roles
      WHERE Roles.Employerid = ${input.employerId}
        AND Roles.RoleName = ${String(op.values._TargetRoleName)}
    `;
    const roleId = roleRows[0]?.RoleID ?? null;
    if (roleId == null) {
      return {
        ...op,
        feature,
        status: "missing-target",
        before,
        after,
        reason: `Role "${String(op.values._TargetRoleName)}" not found on target.`,
      };
    }
    return diffPreview(op, feature, before, { RoleID: roleId });
  }

  if (op.table === "TEmployeeDetail_Fields" && "Section" in op.naturalKey) {
    const section = op.naturalKey.Section;
    const fieldName = op.naturalKey.FieldName;
    const rows = await input.targetDb.$queryRaw<
      Array<Record<string, unknown>>
    >`
      SELECT TOP (1)
          Fields.IsMandatory,
          Fields.IsHidden,
          Fields.IsActive,
          Fields.ValidationRule,
          Fields.FieldID
      FROM dbo.TEmployeeDetail_Fields AS Fields
      INNER JOIN dbo.TEmployeeDetail_Section AS Section
          ON Section.SectionID = Fields.SectionID
      WHERE Fields.EmployerId = ${input.employerId}
        AND ISNULL(Fields.IsDeleted, 0) = 0
        AND Section.Section = ${String(section)}
        AND Fields.FieldName = ${String(fieldName)}
    `;
    const row = rows[0];
    if (!row) {
      return {
        ...op,
        feature,
        status: "missing-target",
        before: null,
        after,
        reason: "Field row not found on target.",
      };
    }
    const before: Record<string, ReproScalar> = {};
    for (const [key, value] of Object.entries(row)) {
      before[key] = normalizeScalar(value);
    }
    return diffPreview(op, feature, before, after);
  }

  // Generic natural-key path — drop EmploymentNumber helper keys that are not columns.
  const lookupKey: Record<string, ReproScalar> = {};
  for (const [key, value] of Object.entries(op.naturalKey)) {
    if (key === "EmploymentNumber" && op.table !== "TEmployeeInfo") {
      continue;
    }
    if (key === "Section") {
      continue;
    }
    lookupKey[key] = value;
  }

  const before = await findRowByNaturalKey(
    input.targetDb,
    op.table,
    lookupKey,
    Object.keys(after),
  );
  if (!before) {
    if (op.op === "update") {
      return {
        ...op,
        feature,
        status: "missing-target",
        before: null,
        after,
        reason: "Row not found on target for update.",
      };
    }
    return {
      ...op,
      feature,
      status: "insert",
      before: null,
      after,
    };
  }
  return diffPreview(op, feature, before, after);
}

function diffPreview(
  op: ReproRowOp,
  feature: ReproPackage["feature"],
  before: Record<string, ReproScalar> | null,
  after: Record<string, ReproScalar>,
): ReproPreviewOp {
  if (!before) {
    return { ...op, feature, status: "insert", before: null, after };
  }
  let changed = false;
  for (const [key, value] of Object.entries(after)) {
    if (!valuesEqual(before[key] ?? null, value)) {
      changed = true;
      break;
    }
  }
  if (!changed) {
    return {
      ...op,
      feature,
      status: "skip",
      before,
      after,
      reason: "Already matches source.",
    };
  }
  return { ...op, feature, status: "update", before, after };
}

export async function previewReproPackages(input: {
  targetDb: HrmsDb;
  employerId: number;
  employmentNumber: string | null;
  sourceEnv: string;
  targetEnv: string;
  packages: ReproPackage[];
}): Promise<ReproPreviewResult> {
  if (!(await employerExists(input.targetDb, input.employerId))) {
    throw new Error(
      `Employer ${input.employerId} does not exist on the target environment.`,
    );
  }

  const targetEmployeeId = await resolveTargetEmployeeId(
    input.targetDb,
    input.employerId,
    input.employmentNumber,
  );

  const ops: ReproPreviewOp[] = [];
  for (const pack of input.packages) {
    for (const op of pack.ops) {
      ops.push(
        await previewOneOp({
          targetDb: input.targetDb,
          employerId: input.employerId,
          employmentNumber: input.employmentNumber,
          targetEmployeeId,
          feature: pack.feature,
          op,
        }),
      );
    }
  }

  const counts = {
    insert: 0,
    update: 0,
    skip: 0,
    missingTarget: 0,
    blocked: 0,
  };
  for (const op of ops) {
    if (op.status === "insert") counts.insert += 1;
    else if (op.status === "update") counts.update += 1;
    else if (op.status === "skip") counts.skip += 1;
    else if (op.status === "missing-target") counts.missingTarget += 1;
    else counts.blocked += 1;
  }

  return {
    employerId: input.employerId,
    employmentNumber: input.employmentNumber,
    sourceEnv: input.sourceEnv,
    targetEnv: input.targetEnv,
    packages: input.packages,
    ops,
    counts,
  };
}
