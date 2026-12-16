import { normalizeScalar } from "../sql";
import type { ReproExtractContext, ReproPackage, ReproRowOp } from "../types";
import { REPRO_ROW_CAP } from "../types";

export async function extractFieldsPackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  const notes: string[] = [
    "Field rows are matched by Section + FieldName + EmployerId (FieldID differs per env).",
  ];
  const ops: ReproRowOp[] = [];

  const rows = await ctx.sourceDb.$queryRaw<
    Array<{
      Section: string | null;
      FieldName: string | null;
      IsMandatory: string | boolean | null;
      IsHidden: string | boolean | null;
      IsActive: string | boolean | null;
      ValidationRule: string | null;
    }>
  >`
    SELECT TOP (${REPRO_ROW_CAP})
        Section.Section,
        Fields.FieldName,
        Fields.IsMandatory,
        Fields.IsHidden,
        Fields.IsActive,
        Fields.ValidationRule
    FROM dbo.TEmployeeDetail_Fields AS Fields
    LEFT JOIN dbo.TEmployeeDetail_Section AS Section
        ON Section.SectionID = Fields.SectionID
    WHERE Fields.EmployerId = ${ctx.employerId}
      AND ISNULL(Fields.IsDeleted, 0) = 0
      AND Fields.ValidationRule IS NOT NULL
      AND LTRIM(RTRIM(Fields.ValidationRule)) <> ''
      AND (
        LEFT(LTRIM(Fields.ValidationRule), 1) <> '{'
        OR RIGHT(RTRIM(Fields.ValidationRule), 1) <> '}'
      )
    ORDER BY Section.Section, Fields.FieldName
  `;

  for (const row of rows) {
    if (!row.Section || !row.FieldName) {
      continue;
    }
    ops.push({
      op: "update",
      table: "TEmployeeDetail_Fields",
      naturalKey: {
        EmployerId: ctx.employerId,
        Section: row.Section,
        FieldName: row.FieldName,
      },
      values: {
        IsMandatory: normalizeScalar(row.IsMandatory),
        IsHidden: normalizeScalar(row.IsHidden),
        IsActive: normalizeScalar(row.IsActive),
        ValidationRule: normalizeScalar(row.ValidationRule),
      },
      note: `${row.Section}.${row.FieldName}`,
    });
  }

  if (ops.length === 0) {
    notes.unshift(
      "No malformed validation-rule field rows sampled on source. Use Fields screen for full catalog compare.",
    );
  }

  return {
    feature: "fields",
    label: "Fields",
    ops,
    notes,
  };
}
