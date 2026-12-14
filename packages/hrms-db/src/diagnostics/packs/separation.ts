import { getEmployeeSeparation } from "../../employee/separation";
import { listDueDeactivations } from "../../employer/separation/lists";
import { listResignationWorkflows } from "../../employer/separation/detail";
import { pullbackStateLabel } from "../../employer/separation/status";
import { finding } from "../findings";
import type { DiagnosticPack, Finding } from "../types";
import { DIAGNOSTIC_EVIDENCE_CAP } from "../types";

export type SeparationCaseSample = {
  resignationDetailId: number;
  approveStatus: string | null;
  isClosed: boolean;
  lastWorkingDate: string | null;
};

export type SeparationTerminationSample = {
  terminationDetailId: number;
  approveStatus: string | null;
  isClosed: boolean;
};

export type SeparationWorkflowSample = {
  requestType: string | null;
  approveStatus: string | null;
  isDeleted: boolean;
  managerActive: string | null;
  transId: number;
};

export function analyzeSeparation(input: {
  employerId: number;
  employmentNumber: string;
  isActive: string | null;
  userActive: string | boolean | null;
  resignations: SeparationCaseSample[];
  terminations: SeparationTerminationSample[];
  workflows: SeparationWorkflowSample[];
  autoAttempts: Array<{ status: string | null; failedReason: string | null }>;
  fnf: Array<{ fnfId: number; fnfStatus: string | null }>;
  blockers: Array<{ requestType: string; employeeName: string | null }>;
  pullbackDate: string | null;
  now?: Date;
}): Finding[] {
  const tab = `/employers/${input.employerId}/employees/${encodeURIComponent(input.employmentNumber)}/separation`;
  const findings: Finding[] = [];
  const now = input.now ?? new Date();
  const latest = input.resignations[0] ?? null;
  const approved = input.resignations.filter(
    (row) => row.approveStatus === "Approved" && !row.isClosed,
  );

  for (const row of approved) {
    if (!row.lastWorkingDate) continue;
    const lwd = new Date(row.lastWorkingDate);
    if (!Number.isNaN(lwd.getTime()) && lwd.getTime() < now.getTime() && input.isActive === "Y") {
      findings.push(
        finding({
          packId: "separation",
          checkId: "lwd-still-active",
          feature: "separation",
          severity: "warning",
          title: "Approved exit is past LWD and still active",
          summary: `Resignation ${row.resignationDetailId} has a last working date in the past while the employee is still active.`,
          suffix: String(row.resignationDetailId),
          evidence: [
            { label: "Case", value: String(row.resignationDetailId) },
            { label: "LWD", value: row.lastWorkingDate },
          ],
          links: [
            { label: "Separation", href: tab },
            {
              label: "Case",
              href: `/employers/${input.employerId}/separation/resignations/${row.resignationDetailId}`,
            },
          ],
        }),
      );
    }
  }

  if (latest?.approveStatus === "Approved") {
    const approvalRows = input.workflows.filter(
      (row) => row.requestType === "ResignationDetails" && !row.isDeleted,
    );
    if (approvalRows.length === 0) {
      findings.push(
        finding({
          packId: "separation",
          checkId: "missing-workflow",
          feature: "separation",
          severity: "warning",
          title: "Approved exit has no resignation workflow",
          summary: `Resignation ${latest.resignationDetailId} is approved and has no ResignationDetails workflow row.`,
          links: [{ label: "Separation", href: tab }],
        }),
      );
    }
    const pendingInactive = approvalRows.filter(
      (row) =>
        row.approveStatus?.trim().toUpperCase() === "P" &&
        row.managerActive?.trim().toUpperCase() === "N",
    );
    if (pendingInactive.length > 0) {
      findings.push(
        finding({
          packId: "separation",
          checkId: "inactive-manager",
          feature: "separation",
          severity: "warning",
          title: "Pending resignation approver is inactive",
          summary: "A pending ResignationDetails workflow row is assigned to an inactive manager.",
          evidence: pendingInactive.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
            label: `Workflow ${row.transId}`,
            value: row.approveStatus ?? "—",
          })),
          links: [{ label: "Separation", href: tab }],
        }),
      );
    }
  }

  const openResignation = input.resignations.some(
    (row) => !row.isClosed && row.approveStatus !== "Rejected" && row.approveStatus !== "Pullback",
  );
  const openTermination = input.terminations.some(
    (row) => !row.isClosed && row.approveStatus !== "Pullback",
  );
  if (openResignation && openTermination) {
    findings.push(
      finding({
        packId: "separation",
        checkId: "both-open",
        feature: "separation",
        severity: "warning",
        title: "Resignation and termination are both open",
        summary: "This employee has an open resignation and an open termination.",
        links: [{ label: "Separation", href: tab }],
      }),
    );
  }

  const pullback = [...input.workflows]
    .filter((row) => row.requestType === "ResignationPullback" && !row.isDeleted)
    .sort((left, right) => right.transId - left.transId)[0];
  const pullbackLabel = pullback
    ? pullbackStateLabel({
        workflowStatus: pullback.approveStatus,
        caseStatus: latest?.approveStatus ?? null,
      })
    : null;
  if (pullbackLabel === "Approved" || pullbackLabel === "Declined") {
    findings.push(
      finding({
        packId: "separation",
        checkId: "pullback-state",
        feature: "separation",
        severity: "info",
        title: `Latest pullback is ${pullbackLabel.toLowerCase()}`,
        summary: `Latest non-deleted ResignationPullback is ${pullbackLabel}. Case status is ${latest?.approveStatus ?? "blank"}. Pullback date is ${input.pullbackDate ?? "blank"}.`,
        evidence: [
          { label: "Case status", value: latest?.approveStatus ?? "—" },
          { label: "Pullback date", value: input.pullbackDate ?? "—" },
          { label: "Workflow", value: pullback?.approveStatus ?? "—" },
        ],
        links: [{ label: "Separation", href: tab }],
      }),
    );
  }

  const latestAuto = input.autoAttempts[0];
  if (latestAuto?.status === "Failed") {
    findings.push(
      finding({
        packId: "separation",
        checkId: "auto-deactivation-failed",
        feature: "separation",
        severity: "warning",
        title: "Latest auto-deactivation failed",
        summary: latestAuto.failedReason?.trim() || "The latest auto-deactivation attempt failed.",
        evidence: [
          { label: "Status", value: latestAuto.status },
          { label: "Reason", value: latestAuto.failedReason ?? "—" },
        ],
        links: [{ label: "Separation", href: tab }],
      }),
    );
  }

  const userActive =
    input.userActive === true ||
    input.userActive === "Y" ||
    input.userActive === "1";
  if (input.isActive === "N" && userActive) {
    findings.push(
      finding({
        packId: "separation",
        checkId: "inactive-user-active",
        feature: "separation",
        severity: "warning",
        title: "Employee is inactive while the login is still active",
        summary: "TEmployee.IsActive is N and the mapped TUsers row is still active.",
        links: [{ label: "Separation", href: tab }],
      }),
    );
  }

  const openFnf = input.fnf.filter(
    (row) => row.fnfStatus != null && row.fnfStatus !== "Closed" && row.fnfStatus !== "Approved",
  );
  if (input.isActive === "N" && openFnf.length > 0) {
    findings.push(
      finding({
        packId: "separation",
        checkId: "fnf-after-deactivation",
        feature: "separation",
        severity: "warning",
        title: "F&F is still open after deactivation",
        summary: `${openFnf.length} F&F rows are not closed while the employee is inactive.`,
        evidence: openFnf.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: `F&F ${row.fnfId}`,
          value: row.fnfStatus ?? "—",
        })),
        links: [{ label: "Separation", href: tab }],
      }),
    );
  }
  if (input.fnf.length > 0 && latest && !latest.isClosed) {
    findings.push(
      finding({
        packId: "separation",
        checkId: "fnf-before-close",
        feature: "separation",
        severity: "info",
        title: "F&F is present while the exit is not closed",
        summary: `Resignation ${latest.resignationDetailId} is not closed and has F&F rows.`,
        links: [{ label: "Separation", href: tab }],
      }),
    );
  }

  if (approved.length > 0 && input.blockers.length > 0) {
    findings.push(
      finding({
        packId: "separation",
        checkId: "deactivation-blockers",
        feature: "separation",
        severity: "warning",
        title: "Deactivation blockers are present",
        summary: `${input.blockers.length} pending items would stop deactivation.`,
        evidence: input.blockers.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: row.requestType,
          value: row.employeeName ?? "—",
        })),
        links: [{ label: "Separation", href: tab }],
      }),
    );
  }

  return findings;
}

export function analyzeDueDeactivations(input: {
  employerId: number;
  totalCount: number;
  rows: Array<{
    kind: string;
    caseId: number;
    employmentNumber: string;
    fullName: string;
    lastWorkingDate: string | null;
  }>;
}): Finding[] {
  if (input.totalCount <= 0) {
    return [];
  }
  return [
    finding({
      packId: "separation",
      checkId: "due-deactivations",
      feature: "separation",
      severity: "warning",
      title: "Due deactivations are still active",
      summary: `${input.totalCount} approved exits have reached last working date and the employee is still active.`,
      evidence: input.rows.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
        label: `${row.employmentNumber} ${row.fullName}`.trim(),
        value: `${row.kind} ${row.caseId}`,
      })),
      links: [{ label: "Deactivations", href: `/employers/${input.employerId}/separation?tab=deactivations` }],
    }),
  ];
}

export const separationPack: DiagnosticPack = {
  id: "separation",
  feature: "separation",
  scopes: ["employee", "employer"],
  checks: [
    {
      id: "exit-state",
      title: "Separation state",
      async run(ctx) {
        if (!ctx.employee || !ctx.employmentNumber) {
          const due = await listDueDeactivations(ctx.db, ctx.employerId, {
            page: 1,
            pageSize: 25,
          });
          return analyzeDueDeactivations({
            employerId: ctx.employerId,
            totalCount: due.totalCount,
            rows: due.rows,
          });
        }
        const snapshot = await getEmployeeSeparation(
          ctx.db,
          ctx.employerId,
          ctx.employmentNumber,
        );
        const latest = snapshot.resignations[0];
        const workflows = latest
          ? await listResignationWorkflows(ctx.db, latest.resignationDetailId)
          : [];
        const users = await ctx.db.$queryRaw<Array<{ IsActive: string | boolean | null }>>`
          SELECT TOP (1) Users.IsActive
          FROM dbo.TUserEmployee AS Mapping
          INNER JOIN dbo.TUsers AS Users
            ON Users.UserID = Mapping.UserID
          WHERE Mapping.EmployeeID = ${ctx.employee.employeeId}
          ORDER BY Users.UserID DESC
        `;
        const pullbackDate = latest
          ? (
              await ctx.db.$queryRaw<Array<{ pullbackdate: Date | string | null }>>`
                SELECT TOP (1) pullbackdate
                FROM dbo.TResignationDetails
                WHERE ResignationDetailId = ${latest.resignationDetailId}
              `
            )[0]?.pullbackdate
          : null;
        return analyzeSeparation({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          isActive: snapshot.isActive,
          userActive: users[0]?.IsActive ?? null,
          resignations: snapshot.resignations,
          terminations: snapshot.terminations,
          workflows,
          autoAttempts: snapshot.deactivation.autoAttempts,
          fnf: snapshot.fnf.masters,
          blockers: snapshot.blockers,
          pullbackDate:
            pullbackDate instanceof Date
              ? pullbackDate.toISOString()
              : pullbackDate == null
                ? null
                : String(pullbackDate),
          now: ctx.now,
        });
      },
    },
  ],
};
