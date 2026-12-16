import { normalizeScalar } from "../sql";
import type { ReproExtractContext, ReproPackage, ReproRowOp } from "../types";
import { REPRO_ROW_CAP } from "../types";

export async function extractUploadsPackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  const notes: string[] = [
    "Only recent non-complete upload headers for this employer are listed. Staging row copy is out of scope for v1.",
  ];
  const ops: ReproRowOp[] = [];

  const rows = await ctx.sourceDb.$queryRaw<
    Array<{
      UploadID: number;
      Status: string | null;
      UploadType: string | null;
      ErrorMessage: string | null;
    }>
  >`
    SELECT TOP (${REPRO_ROW_CAP})
        Upload.UploadID,
        Upload.Status,
        Upload.UploadType,
        Upload.ErrorMessage
    FROM dbo.TEmployeeDetail_Upload AS Upload
    WHERE Upload.EmployerID = ${ctx.employerId}
      AND (
        Upload.Status IS NULL
        OR UPPER(CAST(Upload.Status AS nvarchar(100))) NOT IN ('COMPLETED', 'COMPLETE', 'PROCESSED', 'DONE')
      )
    ORDER BY Upload.UploadID DESC
  `;

  for (const row of rows) {
    ops.push({
      op: "update",
      table: "TEmployeeDetail_Upload",
      naturalKey: {
        EmployerID: ctx.employerId,
        UploadID: row.UploadID,
      },
      values: {
        Status: normalizeScalar(row.Status),
        ErrorMessage: normalizeScalar(row.ErrorMessage),
        UploadType: normalizeScalar(row.UploadType),
      },
      note: `Upload ${row.UploadID} (${row.UploadType ?? "unnamed"}).`,
    });
  }

  if (ops.length === 0) {
    notes.unshift("No open/errored upload headers on source for this employer.");
  }

  return {
    feature: "uploads",
    label: "Uploads",
    ops,
    notes,
  };
}
