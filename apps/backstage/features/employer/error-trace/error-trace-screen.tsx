import { areWritesEnabled } from "@/shared/auth";
import { getSelectedEnvironment } from "@/shared/db";
import { ErrorTracePanel } from "@/features/employer/error-trace/error-trace-panel";
import type { ErrorTraceQuery } from "@/features/employer/error-trace/parse-query";
import { PageHelp } from "@/shared/ui/shell-header-context";

const HELP = [
  {
    id: "intent",
    type: "info" as const,
    title: "Client error → origin → setup data",
    description:
      "Paste the error message a client reported. The catalog shows whether it comes from a stored procedure/function, API, or UI. Setup data applies the Ops Desk repro package(s) for that feature (leave, login, my-details, settings, …) from Replica onto the cookie-selected lower environment, then shows the employee or employer entity to use in HRMS.",
  },
  {
    id: "catalog",
    type: "info" as const,
    title: "Refresh the catalog",
    description:
      "Rebuild the catalog with `npm run index:error-catalog` (or `npm run scan:errors`) from the hrms repo root after SourceCode or HRMS-DATABASE scripts change. Output: content/error-trace/error-catalog.json (message, file, function, condition). Trace + local scan searches the workspace when the catalog misses.",
  },
  {
    id: "writes",
    type: "info" as const,
    title: "Writes",
    description:
      "Setup data writes only when the header environment cookie is a write-enabled lower env (DEV/QA/UAT). REPLICA is never a write target. Feature packages follow the selected origin — not always My Details.",
  },
];

export async function ErrorTraceScreen({
  employerId,
  query,
}: {
  employerId: number;
  query: ErrorTraceQuery;
}): Promise<React.JSX.Element> {
  const targetEnv = await getSelectedEnvironment();
  const writesEnabled = areWritesEnabled(targetEnv);

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 overflow-x-hidden">
      <PageHelp source="error-trace" notes={HELP} />
      <ErrorTracePanel
        employerId={employerId}
        initialEmployee={query.employee}
        writesEnabled={writesEnabled}
        targetEnv={targetEnv}
      />
    </div>
  );
}
