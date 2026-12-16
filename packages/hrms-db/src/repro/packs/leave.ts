import { getEmployeeLeaveBalances } from "../../employee/leave";
import { resolveEmployee } from "../../shared/employee";
import { normalizeScalar } from "../sql";
import type { ReproExtractContext, ReproPackage, ReproRowOp } from "../types";
import { REPRO_ROW_CAP } from "../types";

export async function extractLeavePackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  if (!ctx.employmentNumber) {
    return {
      feature: "leave",
      label: "Leave",
      ops: [],
      notes: ["Employment number is required for the leave package."],
    };
  }

  const resolved = await resolveEmployee(
    ctx.sourceDb,
    ctx.employerId,
    ctx.employmentNumber,
  );
  if (!resolved) {
    return {
      feature: "leave",
      label: "Leave",
      ops: [],
      notes: ["Employee not found on source; leave package skipped."],
    };
  }

  const balances = await getEmployeeLeaveBalances(
    ctx.sourceDb,
    ctx.employerId,
    ctx.employmentNumber,
  );
  const ops: ReproRowOp[] = balances.slice(0, REPRO_ROW_CAP).map((row) => ({
    op: "upsert" as const,
    table: "tLeaveBalance",
    naturalKey: {
      Employerid: ctx.employerId,
      EmploymentNumber: ctx.employmentNumber!,
      leavetype: row.leaveType,
    },
    values: {
      leavetype: row.leaveType,
      balancedays: normalizeScalar(row.balanceDays),
      Employerid: ctx.employerId,
    },
    note: `Leave balance for ${row.leaveName ?? row.leaveType}.`,
  }));

  const notes: string[] = [];
  if (balances.length > REPRO_ROW_CAP) {
    notes.push(`Capped leave balances at ${REPRO_ROW_CAP}.`);
  }
  if (ops.length === 0) {
    notes.push("No leave balances on source.");
  }
  notes.push(
    "Apply resolves empid from the target employment number; leave type codes must exist on the target employer.",
  );

  return {
    feature: "leave",
    label: "Leave",
    ops,
    notes,
  };
}
