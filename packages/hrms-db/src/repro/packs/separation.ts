import { resolveEmployee } from "../../shared/employee";
import { normalizeScalar } from "../sql";
import type { ReproExtractContext, ReproPackage, ReproRowOp } from "../types";
import { REPRO_ROW_CAP } from "../types";

export async function extractSeparationPackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  const notes: string[] = [
    "Resignation detail rows update when the same ResignationDetailId exists on target; otherwise skipped.",
  ];
  const ops: ReproRowOp[] = [];

  if (!ctx.employmentNumber) {
    return {
      feature: "separation",
      label: "Separation",
      ops: [],
      notes: ["Employment number is required for the separation package.", ...notes],
    };
  }

  const resolved = await resolveEmployee(
    ctx.sourceDb,
    ctx.employerId,
    ctx.employmentNumber,
  );
  if (!resolved) {
    return {
      feature: "separation",
      label: "Separation",
      ops: [],
      notes: ["Employee not found on source.", ...notes],
    };
  }

  const resignations = await ctx.sourceDb.$queryRaw<
    Array<{
      ResignationDetailId: number;
      ApproveStatus: string | null;
      LastWorkingDate: Date | string | null;
      IsResignationClose: string | boolean | null;
    }>
  >`
    SELECT TOP (${REPRO_ROW_CAP})
        Detail.ResignationDetailId,
        Detail.ApproveStatus,
        Detail.LastWorkingDate,
        Detail.IsResignationClose
    FROM dbo.TResignationDetails AS Detail
    INNER JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = Detail.EmployeeId
    WHERE Employee.Employerid = ${ctx.employerId}
      AND Detail.EmployeeId = ${resolved.employeeId}
    ORDER BY Detail.ResignationDetailId DESC
  `;

  for (const row of resignations) {
    ops.push({
      op: "update",
      table: "TResignationDetails",
      naturalKey: {
        ResignationDetailId: row.ResignationDetailId,
      },
      values: {
        ApproveStatus: normalizeScalar(row.ApproveStatus),
        LastWorkingDate: normalizeScalar(row.LastWorkingDate),
        IsResignationClose: normalizeScalar(row.IsResignationClose),
      },
      note: `Resignation ${row.ResignationDetailId}.`,
    });
  }

  if (ops.length === 0) {
    notes.unshift("No resignation detail rows on source for this employee.");
  }

  return {
    feature: "separation",
    label: "Separation",
    ops: ops.slice(0, REPRO_ROW_CAP),
    notes,
  };
}
