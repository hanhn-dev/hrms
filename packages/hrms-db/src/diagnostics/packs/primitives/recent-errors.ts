import {
  listActivityLogs,
  listExceptionLogs,
  listTsqlErrorLogs,
} from "../../../employer/logs";
import { capEvidence, finding } from "../../findings";
import type { DiagnosticPack, Finding } from "../../types";
import { DIAGNOSTIC_EVIDENCE_CAP } from "../../types";

export function analyzeRecentErrors(input: {
  employerId: number;
  employmentNumber: string | null;
  exceptionCount: number;
  sqlErrorCount: number;
  activityCount: number;
  exceptionSamples: Array<{ label: string; value: string }>;
  sqlErrorSamples: Array<{ label: string; value: string }>;
}): Finding[] {
  const person = input.employmentNumber
    ? `employee ${input.employmentNumber}`
    : `employer ${input.employerId}`;
  const logsHref = input.employmentNumber
    ? `/employers/${input.employerId}/logs?tab=exceptions&employee=${encodeURIComponent(input.employmentNumber)}`
    : `/employers/${input.employerId}/logs?tab=exceptions`;
  const findings: Finding[] = [
    finding({
      packId: "primitive-recent-errors",
      checkId: "recent-errors",
      feature: "primitives",
      severity:
        input.exceptionCount > 0 || input.sqlErrorCount > 0 ? "warning" : "info",
      title: "Recent technical corroboration",
      summary: `${input.exceptionCount} exceptions, ${input.sqlErrorCount} SQL errors, and ${input.activityCount} activity rows for ${person} in the diagnostic window.`,
      evidence: capEvidence([
        { label: "Exceptions", value: String(input.exceptionCount) },
        { label: "SQL errors", value: String(input.sqlErrorCount) },
        { label: "Activity", value: String(input.activityCount) },
        ...input.exceptionSamples,
        ...input.sqlErrorSamples,
      ]),
      links: [
        { label: "Logs", href: logsHref },
        {
          label: "SQL errors",
          href: `/employers/${input.employerId}/logs?tab=sqlerrors${
            input.employmentNumber
              ? `&employee=${encodeURIComponent(input.employmentNumber)}`
              : ""
          }`,
        },
      ],
    }),
  ];
  return findings;
}

export const recentErrorsPrimitivePack: DiagnosticPack = {
  id: "primitive-recent-errors",
  feature: "primitives",
  scopes: ["employer", "employee"],
  alwaysOn: true,
  checks: [
    {
      id: "recent-errors",
      title: "Recent technical corroboration",
      async run(ctx) {
        const person =
          ctx.employee?.employmentNumber ??
          ctx.employmentNumber ??
          ctx.employee?.fullName ??
          null;
        const filters = {
          from: ctx.windowFrom,
          to: ctx.windowTo,
          person,
          page: 1,
          pageSize: DIAGNOSTIC_EVIDENCE_CAP,
        };
        const [exceptions, sqlErrors, activity] = await Promise.all([
          listExceptionLogs(ctx.db, ctx.employerId, filters),
          listTsqlErrorLogs(ctx.db, ctx.employerId, filters),
          listActivityLogs(ctx.db, ctx.employerId, filters),
        ]);
        const exceptionSamples = [
          ...exceptions.elmah.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row, index) => ({
            label: `Exception ${index + 1}`,
            value: (row.message || row.type || `exception ${index + 1}`).slice(0, 200),
          })),
          ...exceptions.handled.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row, index) => ({
            label: `Handled error ${index + 1}`,
            value: (row.message || `handled ${index + 1}`).slice(0, 200),
          })),
        ];
        const sqlErrorSamples = sqlErrors.rows
          .slice(0, DIAGNOSTIC_EVIDENCE_CAP)
          .map((row, index) => ({
            label: `SQL error ${index + 1}`,
            value: (row.errorMessage || row.procedureName || `SQL error ${index + 1}`).slice(
              0,
              200,
            ),
          }));
        return analyzeRecentErrors({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          exceptionCount: exceptions.elmahTotal + exceptions.handledTotal,
          sqlErrorCount: sqlErrors.totalCount,
          activityCount: activity.totalCount,
          exceptionSamples,
          sqlErrorSamples,
        });
      },
    },
  ],
};

function textish(value: unknown): string {
  return typeof value === "string" ? value : "";
}
