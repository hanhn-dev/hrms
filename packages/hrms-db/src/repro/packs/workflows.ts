import { resolveEmployee } from "../../shared/employee";
import { normalizeScalar } from "../sql";
import type { ReproExtractContext, ReproPackage, ReproRowOp } from "../types";
import { REPRO_ROW_CAP } from "../types";

export async function extractWorkflowsPackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  const notes: string[] = [
    "Pending change-request headers update IsApproved when the same ChangeRequestId exists on target; otherwise skipped.",
    "Workflow definition XML is not copied — use the Workflows screen for definition drift.",
  ];
  const ops: ReproRowOp[] = [];

  if (!ctx.employmentNumber) {
    return {
      feature: "workflows",
      label: "Workflows",
      ops: [],
      notes: ["Employment number is required for the workflows package.", ...notes],
    };
  }

  const resolved = await resolveEmployee(
    ctx.sourceDb,
    ctx.employerId,
    ctx.employmentNumber,
  );
  if (!resolved) {
    return {
      feature: "workflows",
      label: "Workflows",
      ops: [],
      notes: ["Employee not found on source.", ...notes],
    };
  }

  const rows = await ctx.sourceDb.$queryRaw<
    Array<{
      ChangeRequestId: number;
      IsApproved: boolean | number | null;
      RequestType: string | null;
    }>
  >`
    SELECT TOP (${REPRO_ROW_CAP})
        Request.ChangeRequestId,
        Request.IsApproved,
        Request.RequestType
    FROM dbo.TMyDetailsChangeRequests AS Request
    WHERE Request.EmployerId = ${ctx.employerId}
      AND Request.EmployeeId = ${resolved.employeeId}
      AND Request.IsApproved IS NULL
    ORDER BY Request.ChangeRequestId DESC
  `;

  for (const row of rows) {
    ops.push({
      op: "update",
      table: "TMyDetailsChangeRequests",
      naturalKey: {
        EmployerId: ctx.employerId,
        ChangeRequestId: row.ChangeRequestId,
      },
      values: {
        IsApproved: normalizeScalar(row.IsApproved),
        RequestType: normalizeScalar(row.RequestType),
      },
      note: `Pending change request ${row.ChangeRequestId}.`,
    });
  }

  if (ops.length === 0) {
    notes.unshift("No pending change requests on source for this employee.");
  }

  return {
    feature: "workflows",
    label: "Workflows",
    ops,
    notes,
  };
}
