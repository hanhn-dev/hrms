import { resolveEmployee } from "../shared/employee";
import { finding, sortFindings } from "./findings";
import { diagnosticScopeOf, normalizeFeatureFilter, selectDiagnosticPacks } from "./filter";
import { listDiagnosticPacks } from "./registry";
import type {
  DiagnosticContext,
  DiagnosticPack,
  DiagnosticRunInput,
  DiagnosticRunResult,
  Finding,
} from "./types";
import { DIAGNOSTIC_WINDOW_MS } from "./types";

export async function runDiagnostics(
  input: DiagnosticRunInput,
  packs: readonly DiagnosticPack[] = listDiagnosticPacks(),
): Promise<DiagnosticRunResult> {
  const employmentNumber = input.employmentNumber?.trim() || null;
  const feature = normalizeFeatureFilter(input.feature);
  const now = input.now ?? new Date();
  const windowTo = now;
  const windowFrom = new Date(now.getTime() - DIAGNOSTIC_WINDOW_MS);

  let employee = null;
  let employeeMissing = false;
  if (employmentNumber && input.employerId > 0) {
    employee = await resolveEmployee(input.db, input.employerId, employmentNumber);
    employeeMissing = employee == null;
  }

  const selected = selectDiagnosticPacks(packs, { employmentNumber, feature });
  const ctx: DiagnosticContext = {
    db: input.db,
    employerId: input.employerId,
    employmentNumber,
    employee,
    employeeMissing,
    windowFrom,
    windowTo,
    now,
  };

  const findings: Finding[] = [];
  if (input.employerId <= 0) {
    findings.push(
      finding({
        packId: "runner",
        checkId: "employer-scope",
        feature: "primitives",
        severity: "warning",
        title: "Template employer is out of scope",
        summary: "Incident Trace runs against a tenant employer id.",
      }),
    );
    return {
      employerId: input.employerId,
      employmentNumber,
      feature,
      scope: diagnosticScopeOf(employmentNumber),
      packIds: [],
      findings,
    };
  }

  for (const pack of selected) {
    if (employeeMissing && pack.scopes.includes("employee") && !pack.scopes.includes("employer") && !pack.alwaysOn) {
      continue;
    }
    for (const check of pack.checks) {
      try {
        const rows = await check.run(ctx);
        findings.push(...rows);
      } catch (error) {
        findings.push(
          finding({
            packId: pack.id,
            checkId: check.id,
            feature: pack.feature,
            severity: "warning",
            title: `${check.title} could not run`,
            summary:
              error instanceof Error ? error.message : "The check failed.",
            suffix: "error",
          }),
        );
      }
    }
  }

  return {
    employerId: input.employerId,
    employmentNumber,
    feature,
    scope: diagnosticScopeOf(employmentNumber),
    packIds: selected.map((pack) => pack.id),
    findings: sortFindings(findings),
  };
}
