import {
  listEmployerFieldSections,
  listEmployerFields,
} from "../../employer/fields";
import { parseValidationRuleJson } from "../../employer/fields";
import { finding } from "../findings";
import type { DiagnosticPack, Finding } from "../types";
import { DIAGNOSTIC_EVIDENCE_CAP } from "../types";

export function analyzeFields(input: {
  employerId: number;
  sectionCount: number;
  fieldCount: number;
  invalidRules: Array<{ fieldName: string; section: string | null; error: string }>;
}): Finding[] {
  const href = `/employers/${input.employerId}/fields`;
  const findings: Finding[] = [];

  if (input.sectionCount === 0 || input.fieldCount === 0) {
    findings.push(
      finding({
        packId: "fields",
        checkId: "catalog-health",
        feature: "fields",
        severity: "warning",
        title: "Field catalog is empty",
        summary: `This employer has ${input.sectionCount} field sections and ${input.fieldCount} fields on the first page.`,
        links: [{ label: "Fields", href }],
      }),
    );
  }

  if (input.invalidRules.length > 0) {
    findings.push(
      finding({
        packId: "fields",
        checkId: "catalog-health",
        feature: "fields",
        severity: "warning",
        title: "Malformed field validation rules",
        summary: `${input.invalidRules.length} fields on the sampled page have invalid ValidationRule JSON.`,
        suffix: "validation",
        evidence: input.invalidRules.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: row.fieldName,
          value: `${row.section ?? "unsectioned"} · ${row.error}`,
        })),
        links: [{ label: "Fields", href }],
      }),
    );
  }

  if (findings.length === 0) {
    findings.push(
      finding({
        packId: "fields",
        checkId: "catalog-health",
        feature: "fields",
        severity: "ok",
        title: "Field catalog looks populated",
        summary: `${input.sectionCount} sections are present, and sampled validation rules parse.`,
        links: [{ label: "Fields", href }],
      }),
    );
  }

  return findings;
}

export const fieldsPack: DiagnosticPack = {
  id: "fields",
  feature: "fields",
  scopes: ["employer", "employee"],
  checks: [
    {
      id: "catalog-health",
      title: "Field catalog health",
      async run(ctx) {
        const [sections, page] = await Promise.all([
          listEmployerFieldSections(ctx.db, ctx.employerId),
          listEmployerFields(ctx.db, ctx.employerId, { page: 1, pageSize: 25 }),
        ]);
        const invalidRules = page.rows.flatMap((row) => {
          if (!row.validationRule) {
            return [];
          }
          const parsed = parseValidationRuleJson(row.validationRule);
          if (parsed.ok) {
            return [];
          }
          return [
            {
              fieldName: row.fieldName ?? row.displayText ?? `Field ${row.fieldId}`,
              section: row.section,
              error: parsed.error,
            },
          ];
        });
        return analyzeFields({
          employerId: ctx.employerId,
          sectionCount: sections.length,
          fieldCount: page.totalCount,
          invalidRules,
        });
      },
    },
  ],
};
