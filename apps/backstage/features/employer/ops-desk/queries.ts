"use server";

import {
  buildReproPackages,
  isReproFeatureId,
  listExceptionLogs,
  listTsqlErrorLogs,
  parseGraylogPaste,
  runDiagnostics,
  type DiagnosticRunResult,
  type Finding,
  type ParsedGraylogPaste,
  type ReproFeatureId,
  type ReproPackage,
} from "@hrms/db";
import { requireFeature } from "@/shared/auth";
import { getHrmsDb, getSelectedEnvironment } from "@/shared/db";
import { parseEnvironmentName } from "@/shared/db/environments";

export type OpsDeskToolLink = {
  label: string;
  href: string;
};

export type OpsDeskAnalyzeResult = {
  parsed: ParsedGraylogPaste;
  employerId: number;
  employmentNumber: string | null;
  sourceEnv: string;
  targetEnv: string;
  findings: Finding[];
  diagnostic: DiagnosticRunResult;
  packages: ReproPackage[];
  selectedFeatures: ReproFeatureId[];
  tools: OpsDeskToolLink[];
  exceptionCount: number;
  sqlErrorCount: number;
};

function toolLinks(input: {
  employerId: number;
  employmentNumber: string | null;
  feature: string | null;
}): OpsDeskToolLink[] {
  const base = `/employers/${input.employerId}`;
  const employee = input.employmentNumber
    ? encodeURIComponent(input.employmentNumber)
    : null;
  const links: OpsDeskToolLink[] = [
    {
      label: "Incident Trace",
      href: employee
        ? `${base}/incident-trace?employee=${employee}${
            input.feature && input.feature !== "all"
              ? `&feature=${encodeURIComponent(input.feature)}`
              : ""
          }`
        : `${base}/incident-trace`,
    },
    {
      label: "Error Trace",
      href: employee
        ? `${base}/error-trace?employee=${employee}`
        : `${base}/error-trace`,
    },
    {
      label: "Logs · Exceptions",
      href: employee
        ? `${base}/logs?tab=exceptions&employee=${employee}`
        : `${base}/logs?tab=exceptions`,
    },
    {
      label: "Logs · SQL errors",
      href: employee
        ? `${base}/logs?tab=sqlerrors&employee=${employee}`
        : `${base}/logs?tab=sqlerrors`,
    },
    {
      label: "Inspector",
      href: employee
        ? `${base}/inspector?tab=value&value=${employee}`
        : `${base}/inspector`,
    },
    { label: "Data Fix", href: `${base}/data-fix` },
    { label: "Feature Desk", href: `${base}/features` },
  ];
  if (employee) {
    links.push(
      { label: "Employee login", href: `${base}/employees/${employee}/login` },
      { label: "Employee access", href: `${base}/employees/${employee}/access` },
    );
  }
  return links;
}

export async function analyzeOpsDesk(input: {
  employerId: number;
  paste: string;
  employee?: string | null;
  features?: string[] | null;
  sourceEnv?: string | null;
}): Promise<OpsDeskAnalyzeResult> {
  await requireFeature("employers");

  const sourceEnvName = parseEnvironmentName(input.sourceEnv?.trim() || "REPLICA");
  if (!sourceEnvName) {
    throw new Error(
      `Source environment ${input.sourceEnv ?? "REPLICA"} is not configured.`,
    );
  }
  const targetEnv = await getSelectedEnvironment();
  const sourceDb = await getHrmsDb(sourceEnvName);

  const parsed = parseGraylogPaste(input.paste);
  const employerId =
    input.employerId > 0
      ? input.employerId
      : parsed.employerId != null
        ? parsed.employerId
        : 0;
  if (employerId <= 0) {
    throw new Error("Employer id is required. Paste one or open Ops Desk under an employer.");
  }
  if (parsed.employerId != null && parsed.employerId !== employerId) {
    // Prefer route employer; surface mismatch in notes via findings later.
  }

  const employmentNumber =
    input.employee?.trim() ||
    parsed.employmentNumber ||
    null;

  const featureHints = parsed.featureHints;
  const requested = (input.features ?? [])
    .map((value) => value.trim())
    .filter(isReproFeatureId);
  const selectedFeatures: ReproFeatureId[] =
    requested.length > 0
      ? requested
      : featureHints.length > 0
        ? ["identity", ...featureHints]
        : ["identity", "login", "access"];

  const uniqueFeatures = [...new Set(selectedFeatures)];
  const diagnosticFeatureIds = uniqueFeatures.filter(
    (feature): feature is Exclude<ReproFeatureId, "identity"> =>
      feature !== "identity",
  );
  const diagnosticFeature = diagnosticFeatureIds[0] ?? "all";

  const windowTo = new Date();
  const windowFrom = new Date(windowTo.getTime() - 24 * 60 * 60 * 1000);
  const logFilters = {
    from: windowFrom,
    to: windowTo,
    page: 1,
    pageSize: 25,
    person: employmentNumber,
  };

  const [diagnostic, packagesResult, exceptions, sqlErrors] = await Promise.all([
    runDiagnostics({
      db: sourceDb,
      employerId,
      employmentNumber,
      feature: diagnosticFeature,
    }),
    buildReproPackages({
      sourceDb,
      employerId,
      employmentNumber,
      employeeId: parsed.employeeId,
      features: uniqueFeatures,
      auditUserId: 0,
    }),
    listExceptionLogs(sourceDb, employerId, logFilters).catch(() => ({
      elmah: [],
      handled: [],
      elmahTotal: 0,
      handledTotal: 0,
      page: 1,
      pageSize: 25,
    })),
    listTsqlErrorLogs(sourceDb, employerId, logFilters).catch(() => ({
      rows: [],
      totalCount: 0,
      page: 1,
      pageSize: 25,
    })),
  ]);

  return {
    parsed,
    employerId,
    employmentNumber: packagesResult.employmentNumber ?? employmentNumber,
    sourceEnv: sourceEnvName,
    targetEnv,
    findings: diagnostic.findings,
    diagnostic,
    packages: packagesResult.packages,
    selectedFeatures: uniqueFeatures,
    tools: toolLinks({
      employerId,
      employmentNumber: packagesResult.employmentNumber ?? employmentNumber,
      feature: diagnosticFeature,
    }),
    exceptionCount: exceptions.elmahTotal + exceptions.handledTotal,
    sqlErrorCount: sqlErrors.totalCount,
  };
}

export type { DiagnosticRunResult, Finding, ReproPackage, ReproFeatureId };
