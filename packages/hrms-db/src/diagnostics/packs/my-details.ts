import {
  SECTION_RECORD_SPECS,
  listPendingSectionRecords,
  listSectionFormFields,
  listSectionRecords,
} from "../../employee/sections";
import { capFindings, finding } from "../findings";
import type { DiagnosticPack, Finding } from "../types";
import { DIAGNOSTIC_EVIDENCE_CAP } from "../types";

export function analyzePendingVsLive(input: {
  employerId: number;
  employmentNumber: string;
  pending: Array<{
    sectionId: number;
    sectionName: string;
    pendingCount: number;
    liveCount: number;
  }>;
}): Finding[] {
  const pending = input.pending.filter((row) => row.pendingCount > 0);
  if (pending.length === 0) {
    return [
      finding({
        packId: "my-details",
        checkId: "pending-vs-live",
        feature: "my-details",
        severity: "ok",
        title: "No pending My Details rows",
        summary: "Record-registry sections have no pending change-request rows.",
        links: [
          {
            label: "Sections",
            href: `/employers/${input.employerId}/employees/${encodeURIComponent(input.employmentNumber)}/sections`,
          },
        ],
      }),
    ];
  }
  return [
    finding({
      packId: "my-details",
      checkId: "pending-vs-live",
      feature: "my-details",
      severity: "warning",
      title: "Pending My Details changes",
      summary: `${pending.length} sections have pending rows that are not yet live.`,
      evidence: pending.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
        label: row.sectionName,
        value: `${row.pendingCount} pending, ${row.liveCount} live`,
      })),
      links: pending.slice(0, 5).map((row) => ({
        label: row.sectionName,
        href: `/employers/${input.employerId}/employees/${encodeURIComponent(input.employmentNumber)}/sections/${row.sectionId}`,
      })),
    }),
  ];
}

export function analyzeLookupOrphans(input: {
  employerId: number;
  employmentNumber: string;
  orphans: Array<{
    sectionId: number;
    sectionName: string;
    field: string;
    id: number;
    lookupKey: string;
  }>;
}): Finding[] {
  if (input.orphans.length === 0) {
    return [
      finding({
        packId: "my-details",
        checkId: "lookup-orphans",
        feature: "my-details",
        severity: "ok",
        title: "No lookup orphans",
        summary: "Sampled section lookups resolve to a master label.",
        links: [
          {
            label: "Sections",
            href: `/employers/${input.employerId}/employees/${encodeURIComponent(input.employmentNumber)}/sections`,
          },
        ],
      }),
    ];
  }
  return [
    finding({
      packId: "my-details",
      checkId: "lookup-orphans",
      feature: "my-details",
      severity: "warning",
      title: "Lookup orphans on My Details records",
      summary: `${input.orphans.length} lookup ids do not resolve to a master label.`,
      evidence: input.orphans.slice(0, DIAGNOSTIC_EVIDENCE_CAP).map((row) => ({
        label: `${row.sectionName} · ${row.field}`,
        value: `${row.lookupKey} #${row.id}`,
      })),
      links: [
        {
          label: "Sections",
          href: `/employers/${input.employerId}/employees/${encodeURIComponent(input.employmentNumber)}/sections`,
        },
      ],
    }),
  ];
}

export const myDetailsPack: DiagnosticPack = {
  id: "my-details",
  feature: "my-details",
  scopes: ["employee"],
  checks: [
    {
      id: "pending-vs-live",
      title: "Pending vs live",
      async run(ctx) {
        if (!ctx.employee || !ctx.employmentNumber) {
          return [];
        }
        const pending: Array<{
          sectionId: number;
          sectionName: string;
          pendingCount: number;
          liveCount: number;
        }> = [];
        for (const spec of SECTION_RECORD_SPECS) {
          try {
            const listed = await listSectionRecords(ctx.db, {
              employerId: ctx.employerId,
              employmentNumber: ctx.employmentNumber,
              sectionId: spec.sectionId,
            });
            const fields = await listSectionFormFields(ctx.db, {
              employerId: ctx.employerId,
              employmentNumber: ctx.employmentNumber,
              sectionId: spec.sectionId,
            });
            const pendingRows = await listPendingSectionRecords(ctx.db, {
              employerId: ctx.employerId,
              employmentNumber: ctx.employmentNumber,
              sectionId: spec.sectionId,
              fields,
              liveRecords: listed.records,
            });
            pending.push({
              sectionId: spec.sectionId,
              sectionName: spec.sectionName,
              pendingCount: pendingRows.length,
              liveCount: listed.records.length,
            });
          } catch {
            pending.push({
              sectionId: spec.sectionId,
              sectionName: spec.sectionName,
              pendingCount: 0,
              liveCount: 0,
            });
          }
        }
        return analyzePendingVsLive({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          pending,
        });
      },
    },
    {
      id: "lookup-orphans",
      title: "Lookup orphans",
      async run(ctx) {
        if (!ctx.employee || !ctx.employmentNumber) {
          return [];
        }
        const orphans: Array<{
          sectionId: number;
          sectionName: string;
          field: string;
          id: number;
          lookupKey: string;
        }> = [];
        for (const spec of SECTION_RECORD_SPECS) {
          try {
            const listed = await listSectionRecords(ctx.db, {
              employerId: ctx.employerId,
              employmentNumber: ctx.employmentNumber,
              sectionId: spec.sectionId,
            });
            for (const record of listed.records.slice(0, 25)) {
              for (const [field, lookup] of Object.entries(record.lookups)) {
                if (lookup.label == null) {
                  orphans.push({
                    sectionId: spec.sectionId,
                    sectionName: spec.sectionName,
                    field,
                    id: lookup.id,
                    lookupKey: lookup.lookupKey,
                  });
                }
              }
            }
          } catch {
            // Missing tables are reported by other screens; skip the section.
          }
        }
        return capFindings(
          analyzeLookupOrphans({
            employerId: ctx.employerId,
            employmentNumber: ctx.employmentNumber,
            orphans,
          }),
        );
      },
    },
  ],
};
