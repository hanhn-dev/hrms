import { getMenuDiagnosis } from "../../employer/menu";
import { finding } from "../findings";
import type { DiagnosticPack, Finding } from "../types";
import { DIAGNOSTIC_EVIDENCE_CAP } from "../types";

export function analyzeMenuHealth(input: {
  employerId: number;
  health: string;
  inherited: boolean;
  source: string;
  xmlBytes: number;
  inXmlMissingFromHierarchy: Array<{ menuId: number; menuName: string | null }>;
  inHierarchyMissingFromXml: Array<{ menuId: number; menuName: string | null }>;
}): Finding[] {
  const href = `/employers/${input.employerId}/menu`;
  const findings: Finding[] = [];

  if (input.health !== "healthy") {
    findings.push(
      finding({
        packId: "menu",
        checkId: "xml-health",
        feature: "menu",
        severity: input.health === "blank" ? "critical" : "warning",
        title: "Menu XML is not healthy",
        summary: `Menu XML health is ${input.health} (${input.xmlBytes} bytes, source ${input.source}${
          input.inherited ? ", inherited" : ""
        }).`,
        links: [{ label: "Menu", href }],
      }),
    );
  }

  if (input.inXmlMissingFromHierarchy.length > 0) {
    findings.push(
      finding({
        packId: "menu",
        checkId: "xml-health",
        feature: "menu",
        severity: "warning",
        title: "Menu XML ids missing from hierarchy",
        summary: `${input.inXmlMissingFromHierarchy.length} XML menu ids are not in TMenuHierarchy.`,
        suffix: "xml-missing",
        evidence: input.inXmlMissingFromHierarchy
          .slice(0, DIAGNOSTIC_EVIDENCE_CAP)
          .map((row) => ({
            label: String(row.menuId),
            value: row.menuName ?? "unnamed",
          })),
        links: [{ label: "Menu", href }],
      }),
    );
  }

  if (input.inHierarchyMissingFromXml.length > 0) {
    findings.push(
      finding({
        packId: "menu",
        checkId: "xml-health",
        feature: "menu",
        severity: "warning",
        title: "Hierarchy ids missing from menu XML",
        summary: `${input.inHierarchyMissingFromXml.length} hierarchy menu ids are not in the XML.`,
        suffix: "hierarchy-missing",
        evidence: input.inHierarchyMissingFromXml
          .slice(0, DIAGNOSTIC_EVIDENCE_CAP)
          .map((row) => ({
            label: String(row.menuId),
            value: row.menuName ?? "unnamed",
          })),
        links: [{ label: "Menu", href }],
      }),
    );
  }

  if (findings.length === 0) {
    findings.push(
      finding({
        packId: "menu",
        checkId: "xml-health",
        feature: "menu",
        severity: "ok",
        title: "Menu XML looks healthy",
        summary: `Health is ${input.health}; hierarchy and XML ids match.`,
        links: [{ label: "Menu", href }],
      }),
    );
  }

  return findings;
}

export const menuPack: DiagnosticPack = {
  id: "menu",
  feature: "menu",
  scopes: ["employer", "employee"],
  checks: [
    {
      id: "xml-health",
      title: "Menu XML health",
      async run(ctx) {
        const diagnosis = await getMenuDiagnosis(ctx.db, ctx.employerId);
        return analyzeMenuHealth({
          employerId: ctx.employerId,
          health: diagnosis.health,
          inherited: diagnosis.inherited,
          source: diagnosis.source,
          xmlBytes: diagnosis.xmlBytes,
          inXmlMissingFromHierarchy: diagnosis.inXmlMissingFromHierarchy,
          inHierarchyMissingFromXml: diagnosis.inHierarchyMissingFromXml,
        });
      },
    },
  ],
};
