import { listEmployeeApprovers } from "../../employee/approvers";
import {
  listChangeRequests,
  listEmployeeChangeRequests,
  type ChangeRequestListItem,
} from "../../employer/workflows";
import { capFindings, finding } from "../findings";
import type { DiagnosticPack, Finding } from "../types";
import { CHANGE_REQUEST_AGE_MS, DIAGNOSTIC_EVIDENCE_CAP } from "../types";

export function analyzeChangeRequests(input: {
  employerId: number;
  employmentNumber: string | null;
  now: Date;
  rows: Array<{
    changeRequestId: number;
    status: string;
    requestedDate: string | null;
    employmentNumber: string | null;
    employeeName: string;
    workflowName: string | null;
    approverCount: number;
  }>;
}): Finding[] {
  const href = `/employers/${input.employerId}/workflows?tab=requests`;
  const pending = input.rows.filter((row) => row.status === "pending");
  const findings: Finding[] = [];

  if (pending.length === 0) {
    findings.push(
      finding({
        packId: "workflows",
        checkId: "open-requests",
        feature: "workflows",
        severity: "ok",
        title: "No open change requests",
        summary: "The current page of change requests has no pending rows.",
        links: [{ label: "Change requests", href }],
      }),
    );
    return findings;
  }

  findings.push(
    finding({
      packId: "workflows",
      checkId: "open-requests",
      feature: "workflows",
      severity: "warning",
      title: "Open change requests",
      summary: `${pending.length} pending change requests are in the sampled page.`,
      evidence: pending.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
        label: `Request ${row.changeRequestId}`,
        value: `${row.employeeName} · ${row.workflowName ?? "no workflow"} · ${row.requestedDate ?? "no date"}`,
      })),
      links: [{ label: "Change requests", href }],
    }),
  );

  const aged = pending.filter((row) => {
    if (!row.requestedDate) {
      return false;
    }
    const requested = new Date(row.requestedDate).getTime();
    return Number.isFinite(requested) && input.now.getTime() - requested > CHANGE_REQUEST_AGE_MS;
  });
  if (aged.length > 0) {
    findings.push(
      finding({
        packId: "workflows",
        checkId: "open-requests",
        feature: "workflows",
        severity: "warning",
        title: "Aged change requests",
        summary: `${aged.length} pending requests are older than 7 days.`,
        suffix: "aged",
        evidence: aged.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: `Request ${row.changeRequestId}`,
          value: row.requestedDate ?? "—",
        })),
        links: [{ label: "Change requests", href }],
      }),
    );
  }

  const missing = pending.filter((row) => row.approverCount === 0);
  if (missing.length > 0) {
    findings.push(
      finding({
        packId: "workflows",
        checkId: "open-requests",
        feature: "workflows",
        severity: "critical",
        title: "Pending requests with no approvers",
        summary: `${missing.length} pending requests have an empty approver list.`,
        suffix: "approvers",
        evidence: missing.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: `Request ${row.changeRequestId}`,
          value: row.employeeName,
        })),
        links: [{ label: "Change requests", href }],
      }),
    );
  }

  return capFindings(findings);
}

export function analyzeMissingApprovers(input: {
  employerId: number;
  employmentNumber: string;
  rows: Array<{
    pageName: string;
    workflowName: string | null;
    peopleCount: number;
    skipWorkFlow: boolean;
    autoApproved: boolean;
    notificationOnly: boolean;
    note: string | null;
  }>;
}): Finding[] {
  const missing = input.rows.filter(
    (row) =>
      !row.skipWorkFlow &&
      !row.autoApproved &&
      !row.notificationOnly &&
      row.peopleCount === 0,
  );
  if (missing.length === 0) {
    return [];
  }
  return [
    finding({
      packId: "workflows",
      checkId: "missing-approvers",
      feature: "workflows",
      severity: "warning",
      title: "Workflow pages with no approvers",
      summary: `${missing.length} applicable workflow rows have no people assigned.`,
      evidence: missing.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
        label: row.pageName,
        value: `${row.workflowName ?? "no workflow"}${row.note ? ` · ${row.note}` : ""}`,
      })),
      links: [
        {
          label: "Approvers",
          href: `/employers/${input.employerId}/employees/${encodeURIComponent(input.employmentNumber)}/approvers`,
        },
      ],
    }),
  ];
}

function mapRequest(row: ChangeRequestListItem) {
  return {
    changeRequestId: row.changeRequestId,
    status: row.status,
    requestedDate: row.requestedDate,
    employmentNumber: row.employmentNumber,
    employeeName: row.employeeName,
    workflowName: row.workflowName,
    approverCount: row.approvers.length,
  };
}

export const workflowsPack: DiagnosticPack = {
  id: "workflows",
  feature: "workflows",
  scopes: ["employer", "employee"],
  checks: [
    {
      id: "open-requests",
      title: "Open and aged change requests",
      async run(ctx) {
        const page =
          ctx.employee != null
            ? await listEmployeeChangeRequests(
                ctx.db,
                ctx.employerId,
                ctx.employee.employeeId,
                { status: "pending", page: 1, pageSize: 25 },
              )
            : await listChangeRequests(ctx.db, ctx.employerId, {
                status: "pending",
                page: 1,
                pageSize: 25,
              });
        return analyzeChangeRequests({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          now: ctx.now,
          rows: page.rows.map(mapRequest),
        });
      },
    },
    {
      id: "missing-approvers",
      title: "Missing approvers",
      async run(ctx) {
        if (!ctx.employee || !ctx.employmentNumber) {
          return [];
        }
        const approvers = await listEmployeeApprovers(
          ctx.db,
          ctx.employerId,
          ctx.employmentNumber,
        );
        if (!approvers) {
          return [];
        }
        return analyzeMissingApprovers({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          rows: approvers.rows.map((row) => ({
            pageName: row.pageName,
            workflowName: row.workflowName,
            peopleCount: row.people.length,
            skipWorkFlow: row.skipWorkFlow,
            autoApproved: row.autoApproved,
            notificationOnly: row.notificationOnly,
            note: row.note,
          })),
        });
      },
    },
  ],
};
