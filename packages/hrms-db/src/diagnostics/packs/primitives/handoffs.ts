import { finding } from "../../findings";
import { sqlLiteral } from "../../flags";
import type { DiagnosticPack, Finding } from "../../types";

export function valueSearchValue(input: {
  employmentNumber: string | null;
  employeeId: number | null;
}): string {
  if (input.employmentNumber?.trim()) {
    return input.employmentNumber.trim();
  }
  if (input.employeeId != null) {
    return String(input.employeeId);
  }
  return "";
}

export function analyzeValueSearchHandoff(input: {
  employerId: number;
  employmentNumber: string | null;
  employeeId: number | null;
}): Finding[] {
  const value = valueSearchValue(input);
  const href = value
    ? `/employers/${input.employerId}/inspector?tab=value&value=${encodeURIComponent(value)}`
    : `/employers/${input.employerId}/inspector?tab=value`;
  return [
    finding({
      packId: "primitive-value-search",
      checkId: "value-search-handoff",
      feature: "primitives",
      severity: "info",
      title: "Value-search handoff",
      summary: value
        ? `Open Inspector Find a value with ${value} to locate matching rows across tables.`
        : "Open Inspector Find a value and search by employment number or a known id.",
      evidence: value ? [{ label: "Search value", value }] : [],
      links: [{ label: "Inspector value search", href }],
      copyText: value || undefined,
    }),
  ];
}

export function guardedSelectStarter(input: {
  employerId: number;
  employmentNumber: string | null;
  employeeId: number | null;
}): string {
  if (input.employmentNumber) {
    return [
      "SELECT TOP (50)",
      "    Employee.EmployeeId,",
      "    Info.EmploymentNumber,",
      "    Employee.Employerid,",
      "    Employee.IsActive,",
      "    Employee.FName,",
      "    Employee.LName",
      "FROM dbo.TEmployee AS Employee",
      "INNER JOIN dbo.TEmployeeInfo AS Info",
      "    ON Info.EmployeeId = Employee.EmployeeId",
      `WHERE Employee.Employerid = ${input.employerId}`,
      `    AND Info.EmploymentNumber = ${sqlLiteral(input.employmentNumber)}`,
    ].join("\n");
  }
  if (input.employeeId != null) {
    return [
      "SELECT TOP (50) *",
      "FROM dbo.TEmployee AS Employee",
      `WHERE Employee.Employerid = ${input.employerId}`,
      `    AND Employee.EmployeeId = ${input.employeeId}`,
    ].join("\n");
  }
  return [
    "SELECT TOP (50)",
    "    Employee.EmployeeId,",
    "    Info.EmploymentNumber,",
    "    Employee.Employerid,",
    "    Employee.IsActive",
    "FROM dbo.TEmployee AS Employee",
    "INNER JOIN dbo.TEmployeeInfo AS Info",
    "    ON Info.EmployeeId = Employee.EmployeeId",
    `WHERE Employee.Employerid = ${input.employerId}`,
    "ORDER BY Employee.EmployeeId",
  ].join("\n");
}

export function analyzeSelectStarter(input: {
  employerId: number;
  employmentNumber: string | null;
  employeeId: number | null;
}): Finding[] {
  const sql = guardedSelectStarter(input);
  return [
    finding({
      packId: "primitive-select-starter",
      checkId: "select-starter",
      feature: "primitives",
      severity: "info",
      title: "Guarded SELECT starter",
      summary:
        "Copy this employer-scoped SELECT into Data Builder Studio. It is read-only and limited to 50 rows.",
      evidence: [{ label: "SQL", value: sql.replace(/\s+/g, " ").slice(0, 240) }],
      links: [{ label: "Data Builder Studio", href: "/dbs" }],
      copyText: sql,
    }),
  ];
}

export function analyzeEnvCompareHandoff(input: {
  employerId: number;
  employmentNumber: string | null;
  employeeId: number | null;
}): Finding[] {
  const sql = guardedSelectStarter(input);
  return [
    finding({
      packId: "primitive-env-compare",
      checkId: "env-compare-handoff",
      feature: "primitives",
      severity: "info",
      title: "Environment compare handoff",
      summary:
        "Run the guarded SELECT, then compare the table query across DEV/QA and REPLICA from the grid or Data Builder Studio.",
      evidence: [
        { label: "EmployerId", value: String(input.employerId) },
        {
          label: "Person key",
          value: input.employmentNumber ?? (input.employeeId == null ? "employer" : String(input.employeeId)),
        },
      ],
      links: [
        { label: "Data Builder Studio compare", href: "/dbs" },
        {
          label: "Inspector",
          href: `/employers/${input.employerId}/inspector`,
        },
      ],
      copyText: sql,
    }),
  ];
}

export const valueSearchPrimitivePack: DiagnosticPack = {
  id: "primitive-value-search",
  feature: "primitives",
  scopes: ["employer", "employee"],
  alwaysOn: true,
  checks: [
    {
      id: "value-search-handoff",
      title: "Value-search handoff",
      async run(ctx) {
        return analyzeValueSearchHandoff({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          employeeId: ctx.employee?.employeeId ?? null,
        });
      },
    },
  ],
};

export const envComparePrimitivePack: DiagnosticPack = {
  id: "primitive-env-compare",
  feature: "primitives",
  scopes: ["employer", "employee"],
  alwaysOn: true,
  checks: [
    {
      id: "env-compare-handoff",
      title: "Env-compare handoff",
      async run(ctx) {
        return analyzeEnvCompareHandoff({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          employeeId: ctx.employee?.employeeId ?? null,
        });
      },
    },
  ],
};

export const selectStarterPrimitivePack: DiagnosticPack = {
  id: "primitive-select-starter",
  feature: "primitives",
  scopes: ["employer", "employee"],
  alwaysOn: true,
  checks: [
    {
      id: "select-starter",
      title: "Guarded SELECT starter",
      async run(ctx) {
        return analyzeSelectStarter({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          employeeId: ctx.employee?.employeeId ?? null,
        });
      },
    },
  ],
};
