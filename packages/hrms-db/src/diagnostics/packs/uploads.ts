import { listCreationStaging, listUploads } from "../../employer/uploads";
import { capFindings, finding } from "../findings";
import type { DiagnosticPack, Finding } from "../types";
import { DIAGNOSTIC_EVIDENCE_CAP } from "../types";

export function analyzeUploads(input: {
  employerId: number;
  rows: Array<{
    uploadId: number;
    status: string | null;
    type: string | null;
    stuck: boolean;
    expired: boolean;
    invalid: number;
    unprocessed: number;
    errorMessage: string | null;
  }>;
  orphanCounts: Array<{ uploadId: number; orphanCount: number }>;
}): Finding[] {
  const href = `/employers/${input.employerId}/uploads`;
  const findings: Finding[] = [];
  const stuck = input.rows.filter((row) => row.stuck);
  const expired = input.rows.filter((row) => row.expired);
  const errored = input.rows.filter(
    (row) => row.invalid > 0 || row.unprocessed > 0 || Boolean(row.errorMessage),
  );

  if (stuck.length > 0) {
    findings.push(
      finding({
        packId: "uploads",
        checkId: "job-health",
        feature: "uploads",
        severity: "warning",
        title: "Stuck upload jobs",
        summary: `${stuck.length} uploads look stuck.`,
        evidence: stuck.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: `Upload ${row.uploadId}`,
          value: `${row.status ?? "unknown"} · ${row.type ?? "unknown"}`,
        })),
        links: stuck.slice(0, 3).map((row) => ({
          label: `Upload ${row.uploadId}`,
          href: `/employers/${input.employerId}/uploads/${row.uploadId}`,
        })),
      }),
    );
  }

  if (expired.length > 0) {
    findings.push(
      finding({
        packId: "uploads",
        checkId: "job-health",
        feature: "uploads",
        severity: "info",
        title: "Expired upload jobs",
        summary: `${expired.length} uploads are past the expiry window.`,
        suffix: "expired",
        evidence: expired.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: `Upload ${row.uploadId}`,
          value: row.status ?? "unknown",
        })),
        links: [{ label: "Bulk Uploads", href }],
      }),
    );
  }

  if (errored.length > 0) {
    findings.push(
      finding({
        packId: "uploads",
        checkId: "job-health",
        feature: "uploads",
        severity: "warning",
        title: "Upload error counts",
        summary: `${errored.length} uploads have invalid or unprocessed rows, or an error message.`,
        suffix: "errors",
        evidence: errored.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: `Upload ${row.uploadId}`,
          value: `invalid ${row.invalid}, unprocessed ${row.unprocessed}${
            row.errorMessage ? ` · ${row.errorMessage}` : ""
          }`,
        })),
        links: [{ label: "Bulk Uploads", href }],
      }),
    );
  }

  const orphans = input.orphanCounts.filter((row) => row.orphanCount > 0);
  if (orphans.length > 0) {
    findings.push(
      finding({
        packId: "uploads",
        checkId: "job-health",
        feature: "uploads",
        severity: "warning",
        title: "Creation staging orphans",
        summary: `${orphans.length} creation uploads have staging rows that did not match a live employee.`,
        suffix: "orphans",
        evidence: orphans.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
          label: `Upload ${row.uploadId}`,
          value: `${row.orphanCount} orphans`,
        })),
        links: orphans.slice(0, 3).map((row) => ({
          label: `Upload ${row.uploadId}`,
          href: `/employers/${input.employerId}/uploads/${row.uploadId}`,
        })),
      }),
    );
  }

  if (findings.length === 0) {
    findings.push(
      finding({
        packId: "uploads",
        checkId: "job-health",
        feature: "uploads",
        severity: "ok",
        title: "No upload anomalies on the sampled page",
        summary: "The latest uploads are not stuck, expired, or showing error counts.",
        links: [{ label: "Bulk Uploads", href }],
      }),
    );
  }

  return capFindings(findings);
}

export const uploadsPack: DiagnosticPack = {
  id: "uploads",
  feature: "uploads",
  scopes: ["employer", "employee"],
  checks: [
    {
      id: "job-health",
      title: "Staging orphans and error counts",
      async run(ctx) {
        const page = await listUploads(ctx.db, ctx.employerId, {
          page: 1,
          pageSize: 25,
        });
        const creation = page.rows
          .filter((row) => row.type === "creation")
          .slice(0, 5);
        const orphanCounts = [];
        for (const row of creation) {
          const staging = await listCreationStaging(
            ctx.db,
            ctx.employerId,
            row.uploadId,
            { page: 1, pageSize: 25 },
          );
          orphanCounts.push({
            uploadId: row.uploadId,
            orphanCount: staging.orphanCount,
          });
        }
        return analyzeUploads({
          employerId: ctx.employerId,
          rows: page.rows.map((row) => ({
            uploadId: row.uploadId,
            status: row.status,
            type: row.type,
            stuck: row.stuck,
            expired: row.expired,
            invalid: row.invalid,
            unprocessed: row.unprocessed,
            errorMessage: row.errorMessage,
          })),
          orphanCounts,
        });
      },
    },
  ],
};
