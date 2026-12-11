import { loadEmployeeAccess } from "../../employee/access";
import { capFindings, finding } from "../findings";
import type { DiagnosticPack, Finding } from "../types";
import { DIAGNOSTIC_EVIDENCE_CAP } from "../types";

export function analyzeAccessGrants(input: {
  employerId: number;
  employmentNumber: string;
  userId: number | null;
  roleName: string | null;
  visibleMenus: number;
  visibleTabs: number;
  tabMasterRows: number;
  tabMasterCause: string;
  hiddenMenuNames: string[];
}): Finding[] {
  const href = `/employers/${input.employerId}/employees/${encodeURIComponent(input.employmentNumber)}/access`;
  const findings: Finding[] = [
    finding({
      packId: "access",
      checkId: "grant-summary",
      feature: "access",
      severity: input.visibleMenus === 0 ? "warning" : "info",
      title: "Role and tab grant summary",
      summary: `${input.visibleMenus} menus and ${input.visibleTabs} tabs would show for role ${input.roleName ?? "none"}.`,
      evidence: [
        { label: "UserId", value: input.userId == null ? "—" : String(input.userId) },
        { label: "Role", value: input.roleName ?? "—" },
        { label: "Visible menus", value: String(input.visibleMenus) },
        { label: "Visible tabs", value: String(input.visibleTabs) },
        { label: "Tab master rows", value: String(input.tabMasterRows) },
      ],
      links: [{ label: "Access", href }],
    }),
  ];

  if (input.userId == null) {
    findings.push(
      finding({
        packId: "access",
        checkId: "grant-summary",
        feature: "access",
        severity: "warning",
        title: "No login user is mapped",
        summary: "Access grants cannot resolve without a TUsers mapping.",
        suffix: "no-user",
        links: [{ label: "Access", href }],
      }),
    );
  }

  if (input.tabMasterRows === 0) {
    findings.push(
      finding({
        packId: "access",
        checkId: "grant-summary",
        feature: "access",
        severity: "critical",
        title: "Tab master is empty",
        summary: input.tabMasterCause,
        suffix: "tab-master",
        links: [{ label: "Access", href }],
      }),
    );
  }

  if (input.hiddenMenuNames.length > 0 && input.visibleMenus === 0) {
    findings.push(
      finding({
        packId: "access",
        checkId: "grant-summary",
        feature: "access",
        severity: "warning",
        title: "No menus would show",
        summary: "Neither role nor user grants make a menu visible.",
        suffix: "no-menus",
        evidence: input.hiddenMenuNames
          .slice(0, DIAGNOSTIC_EVIDENCE_CAP)
          .map((name) => ({ label: "Hidden menu", value: name })),
        links: [{ label: "Access", href }],
      }),
    );
  }

  return capFindings(findings);
}

export const accessPack: DiagnosticPack = {
  id: "access",
  feature: "access",
  scopes: ["employee"],
  checks: [
    {
      id: "grant-summary",
      title: "Role and tab grants",
      async run(ctx) {
        if (!ctx.employee || !ctx.employmentNumber) {
          return [];
        }
        const access = await loadEmployeeAccess(ctx.db, {
          employerId: ctx.employerId,
          userId: ctx.employee.userId,
          roleId: ctx.employee.roleId,
        });
        return analyzeAccessGrants({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          userId: ctx.employee.userId,
          roleName: ctx.employee.roleName,
          visibleMenus: access.menus.filter((row) => row.wouldShow === "Y").length,
          visibleTabs: access.tabs.filter((row) => row.wouldShow === "Y").length,
          tabMasterRows: access.tabMaster.tabMasterRows,
          tabMasterCause: access.tabMaster.likelyCause,
          hiddenMenuNames: access.menus
            .filter((row) => row.wouldShow !== "Y")
            .map((row) => row.menuName ?? `Menu ${row.menuId}`),
        });
      },
    },
  ],
};
