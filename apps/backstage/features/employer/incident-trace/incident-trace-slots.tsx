import { Alert } from "antd";
import { IncidentTraceFindings } from "@/features/employer/incident-trace/incident-trace-findings";
import { runIncidentTrace } from "@/features/employer/incident-trace/queries";
import type { IncidentTraceQuery } from "@/features/employer/incident-trace/parse-query";
import type { DiagnosticRunResult } from "@hrms/db";

export async function IncidentTraceSlot({
  employerId,
  query,
}: {
  employerId: number;
  query: IncidentTraceQuery;
}): Promise<React.JSX.Element> {
  let result: DiagnosticRunResult | null = null;
  let errorMessage: string | null = null;
  try {
    result = await runIncidentTrace({
      employerId,
      employee: query.employee,
      feature: query.feature,
    });
  } catch (error) {
    errorMessage =
      error instanceof Error
        ? error.message
        : "Incident Trace could not run.";
  }

  if (errorMessage || result == null) {
    return (
      <Alert
        type="error"
        title={errorMessage ?? "Incident Trace could not run."}
      />
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 overflow-x-auto">
      <Alert
        type="info"
        title={`${result.findings.length} findings from ${result.packIds.length} packs (${result.scope} scope, feature ${result.feature}).`}
      />
      <IncidentTraceFindings findings={result.findings} />
    </div>
  );
}
