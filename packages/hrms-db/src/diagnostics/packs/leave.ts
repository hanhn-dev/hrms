import { getEmployeeLeaveBalances } from "../../employee/leave";
import { finding } from "../findings";
import type { DiagnosticPack, Finding } from "../types";
import { DIAGNOSTIC_EVIDENCE_CAP } from "../types";

export function analyzeLeaveBalances(input: {
  employerId: number;
  employmentNumber: string;
  rows: Array<{
    leaveType: string;
    leaveName: string | null;
    balanceDays: number | null;
  }>;
}): Finding[] {
  const href = `/employers/${input.employerId}/employees/${encodeURIComponent(input.employmentNumber)}/leave`;
  const findings: Finding[] = [];
  const negative = input.rows.filter(
    (row) => row.balanceDays != null && row.balanceDays < 0,
  );
  const missingType = input.rows.filter(
    (row) => row.leaveName == null || row.leaveName.trim() === "",
  );

  if (negative.length > 0) {
    findings.push(
      finding({
        packId: "leave",
        checkId: "balance-anomalies",
        feature: "leave",
        severity: "warning",
        title: "Negative leave balances",
        summary: `${negative.length} leave balances are below zero.`,
        evidence: negative.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: row.leaveName ?? row.leaveType,
          value: String(row.balanceDays),
        })),
        links: [{ label: "Leave", href }],
      }),
    );
  }

  if (missingType.length > 0) {
    findings.push(
      finding({
        packId: "leave",
        checkId: "balance-anomalies",
        feature: "leave",
        severity: "warning",
        title: "Leave balances missing a type name",
        summary: `${missingType.length} balances have no matching leave type name for this employer.`,
        suffix: "missing-type",
        evidence: missingType.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: row.leaveType,
          value: row.balanceDays == null ? "—" : String(row.balanceDays),
        })),
        links: [{ label: "Leave", href }],
      }),
    );
  }

  if (input.rows.length === 0) {
    findings.push(
      finding({
        packId: "leave",
        checkId: "balance-anomalies",
        feature: "leave",
        severity: "info",
        title: "No leave balances",
        summary: "This employee has no tLeaveBalance rows.",
        suffix: "empty",
        links: [{ label: "Leave", href }],
      }),
    );
  }

  if (findings.length === 0) {
    findings.push(
      finding({
        packId: "leave",
        checkId: "balance-anomalies",
        feature: "leave",
        severity: "ok",
        title: "Leave balances look consistent",
        summary: `${input.rows.length} balances are non-negative and resolve to a leave type.`,
        links: [{ label: "Leave", href }],
      }),
    );
  }

  return findings;
}

export const leavePack: DiagnosticPack = {
  id: "leave",
  feature: "leave",
  scopes: ["employee"],
  checks: [
    {
      id: "balance-anomalies",
      title: "Balance anomalies",
      async run(ctx) {
        if (!ctx.employee || !ctx.employmentNumber) {
          return [];
        }
        const rows = await getEmployeeLeaveBalances(
          ctx.db,
          ctx.employerId,
          ctx.employmentNumber,
        );
        return analyzeLeaveBalances({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          rows,
        });
      },
    },
  ],
};
