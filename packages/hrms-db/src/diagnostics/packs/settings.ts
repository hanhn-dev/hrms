import { getCustomerSettings, getEmployerSettings } from "../../employer/settings";
import { finding } from "../findings";
import { flagOff, flagOn, textOf } from "../flags";
import type { DiagnosticPack, Finding } from "../types";

export const SETTINGS_ALLOWLIST = [
  "IsEmailLoginEnabled",
  "IsOffice365LoginEnabled",
  "IsExternalLogin",
  "IsForgotPasswordEnabled",
  "IsEmployeeProfileChange",
  "AllowChangingEmploymentNumber",
  "AllowPartialWorkflow",
  "IsStateMandatoryMyDetails",
] as const;

export function analyzeSettings(input: {
  employerId: number;
  values: Record<string, unknown>;
  missingColumns: string[];
  failedAttempts: number | null;
}): Finding[] {
  const href = `/employers/${input.employerId}`;
  const findings: Finding[] = [];
  const emailLogin = input.values.IsEmailLoginEnabled;
  const officeLogin = input.values.IsOffice365LoginEnabled;
  const externalLogin = input.values.IsExternalLogin;

  if (flagOff(emailLogin) && flagOff(officeLogin) && flagOff(externalLogin)) {
    findings.push(
      finding({
        packId: "settings",
        checkId: "break-glass",
        feature: "settings",
        severity: "critical",
        title: "No login method is enabled",
        summary:
          "Email login, Office 365 login, and external login are all off for this employer.",
        evidence: SETTINGS_ALLOWLIST.filter((key) => key in input.values).map(
          (key) => ({ label: key, value: textOf(input.values[key]) || "—" }),
        ),
        links: [{ label: "Employer settings", href }],
      }),
    );
  }

  if (flagOff(input.values.IsEmployeeProfileChange)) {
    findings.push(
      finding({
        packId: "settings",
        checkId: "break-glass",
        feature: "settings",
        severity: "info",
        title: "Employee profile change is off",
        summary: "IsEmployeeProfileChange is disabled, so My Details edits may be blocked.",
        suffix: "profile-change",
        links: [{ label: "Employer settings", href }],
      }),
    );
  }

  if (input.missingColumns.length > 0) {
    findings.push(
      finding({
        packId: "settings",
        checkId: "break-glass",
        feature: "settings",
        severity: "warning",
        title: "Customer setting columns are missing",
        summary: `${input.missingColumns.length} catalog columns are absent on this database.`,
        suffix: "missing-columns",
        evidence: input.missingColumns.slice(0, 10).map((name) => ({
          label: "Missing column",
          value: name,
        })),
        links: [{ label: "Employer settings", href }],
      }),
    );
  }

  findings.push(
    finding({
      packId: "settings",
      checkId: "break-glass",
      feature: "settings",
      severity: "info",
      title: "Break-glass settings snapshot",
      summary: `Failed-attempt lockout threshold is ${
        input.failedAttempts == null ? "unset" : String(input.failedAttempts)
      }.`,
      suffix: "snapshot",
      evidence: SETTINGS_ALLOWLIST.map((key) => ({
        label: key,
        value: key in input.values ? textOf(input.values[key]) || "—" : "not loaded",
      })),
      links: [{ label: "Employer settings", href }],
    }),
  );

  if (flagOn(input.values.AllowChangingEmploymentNumber)) {
    findings.push(
      finding({
        packId: "settings",
        checkId: "break-glass",
        feature: "settings",
        severity: "info",
        title: "Employment number changes are allowed",
        summary: "AllowChangingEmploymentNumber is on.",
        suffix: "employment-number",
        links: [{ label: "Employer settings", href }],
      }),
    );
  }

  return findings;
}

export const settingsPack: DiagnosticPack = {
  id: "settings",
  feature: "settings",
  scopes: ["employer", "employee"],
  checks: [
    {
      id: "break-glass",
      title: "Break-glass settings",
      async run(ctx) {
        const [settings, employer] = await Promise.all([
          getCustomerSettings(ctx.db, ctx.employerId),
          getEmployerSettings(ctx.db, ctx.employerId),
        ]);
        return analyzeSettings({
          employerId: ctx.employerId,
          values: (settings?.values ?? {}) as Record<string, unknown>,
          missingColumns: (settings?.missingColumns ?? []).map(
            (column) => `${column.table}.${column.column}`,
          ),
          failedAttempts: employer?.failedAttempts ?? null,
        });
      },
    },
  ],
};
