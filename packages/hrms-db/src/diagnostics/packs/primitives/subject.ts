import { getEmployerSettings } from "../../../employer/settings";
import { getEmployeeProfile } from "../../../employee/profile";
import { resolveEmployee } from "../../../shared/employee";
import { finding } from "../../findings";
import { employeeInactive, textOf } from "../../flags";
import type { DiagnosticPack, Finding } from "../../types";
import type { ResolvedEmployee } from "../../../shared/employee";

export function analyzeSubject(input: {
  employerId: number;
  employmentNumber: string | null;
  employee: ResolvedEmployee | null;
  employeeMissing: boolean;
}): Finding[] {
  const links = [
    {
      label: "Employees",
      href: `/employers/${input.employerId}/employees`,
    },
  ];
  if (input.employmentNumber && input.employeeMissing) {
    return [
      finding({
        packId: "primitive-subject",
        checkId: "subject-resolve",
        feature: "primitives",
        severity: "critical",
        title: "Employee was not found",
        summary: `Employment number ${input.employmentNumber} does not resolve for employer ${input.employerId}.`,
        evidence: [
          { label: "EmployerId", value: String(input.employerId) },
          { label: "Employment number", value: input.employmentNumber },
        ],
        links,
      }),
    ];
  }
  if (!input.employee) {
    return [
      finding({
        packId: "primitive-subject",
        checkId: "subject-resolve",
        feature: "primitives",
        severity: "info",
        title: "Employer subject",
        summary:
          "No employee was supplied. Employer-scoped packs and primitives still run.",
        evidence: [{ label: "EmployerId", value: String(input.employerId) }],
        links,
      }),
    ];
  }

  const employee = input.employee;
  const findings: Finding[] = [
    finding({
      packId: "primitive-subject",
      checkId: "subject-resolve",
      feature: "primitives",
      severity: "info",
      title: "Subject resolved",
      summary: `${employee.fullName} (${employee.employmentNumber}) at ${employee.employerName ?? `employer ${employee.employerId}`}.`,
      evidence: [
        { label: "EmployeeId", value: String(employee.employeeId) },
        { label: "Employment number", value: employee.employmentNumber },
        { label: "EmployerId", value: String(employee.employerId) },
        { label: "Active", value: textOf(employee.isActive) || "—" },
        { label: "UserId", value: employee.userId == null ? "—" : String(employee.userId) },
        { label: "Role", value: employee.roleName ?? "—" },
        {
          label: "User mappings",
          value: String(employee.userEmployeeMappingCount),
        },
      ],
      links: [
        {
          label: "Profile",
          href: `/employers/${input.employerId}/employees/${encodeURIComponent(employee.employmentNumber)}`,
        },
      ],
    }),
  ];

  if (employee.userEmployeeMappingCount !== 1) {
    findings.push(
      finding({
        packId: "primitive-subject",
        checkId: "subject-resolve",
        feature: "primitives",
        severity: "warning",
        title: "User mapping count is not one",
        summary: `TUserEmployee has ${employee.userEmployeeMappingCount} rows for this employee.`,
        suffix: "mapping",
        evidence: [
          {
            label: "Mapping count",
            value: String(employee.userEmployeeMappingCount),
          },
        ],
        links: [
          {
            label: "Login",
            href: `/employers/${input.employerId}/employees/${encodeURIComponent(employee.employmentNumber)}/login`,
          },
        ],
      }),
    );
  }

  if (employeeInactive(employee.isActive)) {
    findings.push(
      finding({
        packId: "primitive-subject",
        checkId: "subject-resolve",
        feature: "primitives",
        severity: "warning",
        title: "Employee is not active",
        summary: `IsActive is ${textOf(employee.isActive) || "empty"}.`,
        suffix: "inactive",
        links: [
          {
            label: "Profile",
            href: `/employers/${input.employerId}/employees/${encodeURIComponent(employee.employmentNumber)}`,
          },
        ],
      }),
    );
  }

  return findings;
}

export const subjectPrimitivePack: DiagnosticPack = {
  id: "primitive-subject",
  feature: "primitives",
  scopes: ["employer", "employee"],
  alwaysOn: true,
  checks: [
    {
      id: "subject-resolve",
      title: "Subject resolve",
      async run(ctx) {
        const findings = analyzeSubject({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          employee: ctx.employee,
          employeeMissing: ctx.employeeMissing,
        });
        const settings = await getEmployerSettings(ctx.db, ctx.employerId);
        if (!settings) {
          findings.push(
            finding({
              packId: "primitive-subject",
              checkId: "subject-resolve",
              feature: "primitives",
              severity: "critical",
              title: "Employer was not found",
              summary: `Employer ${ctx.employerId} has no TEmployerDetails row.`,
              suffix: "employer-missing",
            }),
          );
        } else {
          findings.push(
            finding({
              packId: "primitive-subject",
              checkId: "subject-resolve",
              feature: "primitives",
              severity: "info",
              title: "Employer context",
              summary: `${settings.employerName} (${settings.employerId}).`,
              suffix: "employer",
              evidence: [
                { label: "Employer", value: settings.employerName },
                { label: "Active", value: textOf(settings.isActive) || "—" },
                {
                  label: "Parent employer",
                  value:
                    settings.parentEmployerId == null
                      ? "—"
                      : String(settings.parentEmployerId),
                },
                { label: "Time zone", value: settings.timeZone ?? "—" },
              ],
              links: [
                {
                  label: "Employer settings",
                  href: `/employers/${ctx.employerId}`,
                },
              ],
            }),
          );
        }
        if (ctx.employee) {
          const profile = await getEmployeeProfile(
            ctx.db,
            ctx.employerId,
            ctx.employee.employmentNumber,
          );
          if (profile) {
            findings.push(
              finding({
                packId: "primitive-subject",
                checkId: "subject-resolve",
                feature: "primitives",
                severity: "info",
                title: "Employment context",
                summary: `${profile.designation ?? "No designation"} · ${profile.locationName ?? "No location"} · ${profile.businessUnitName ?? "No business unit"}.`,
                suffix: "profile",
                evidence: [
                  { label: "Designation", value: profile.designation ?? "—" },
                  { label: "Location", value: profile.locationName ?? "—" },
                  {
                    label: "Business unit",
                    value: profile.businessUnitName ?? "—",
                  },
                  {
                    label: "Reports to",
                    value: profile.reportsToName ?? "—",
                  },
                ],
              }),
            );
          }
        }
        return findings;
      },
    },
  ],
};

export { resolveEmployee };
