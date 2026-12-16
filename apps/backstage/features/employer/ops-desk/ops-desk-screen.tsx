import { areWritesEnabled } from "@/shared/auth";
import { getSelectedEnvironment } from "@/shared/db";
import { PageHelp } from "@/shared/ui";
import { OpsDeskPanel } from "@/features/employer/ops-desk/ops-desk-panel";
import type { OpsDeskQuery } from "@/features/employer/ops-desk/parse-query";

const HELP = [
  {
    id: "hub",
    type: "info" as const,
    title: "Central place to solve issues",
    description:
      "Start from an Intake tab, analyze on REPLICA (or another source env), review findings, open specialized tools, then preview and apply repro packages on the cookie-selected lower environment.",
  },
  {
    id: "intake",
    type: "info" as const,
    title: "Intake tabs",
    description:
      "Graylog is the first intake path (paste an error blob). Add other tabs later for cases that never hit Graylog — for example Logs, employment number only, or a ticket id.",
  },
  {
    id: "envs",
    type: "info" as const,
    title: "Source vs target",
    description:
      "Analyze reads the source environment (default REPLICA). Reproduce writes only to the environment selected in the header cookie (DEV/QA/UAT with writes enabled). REPLICA is never a write target.",
  },
  {
    id: "packages",
    type: "info" as const,
    title: "Feature packages",
    description:
      "Packages mirror Incident Trace feature packs plus an identity shell. Natural keys are used so FieldID / EmployeeId differences across environments do not break apply.",
  },
];

export async function OpsDeskScreen({
  employerId,
  query,
}: {
  employerId: number;
  query: OpsDeskQuery;
}): Promise<React.JSX.Element> {
  const targetEnv = await getSelectedEnvironment();
  const writesEnabled = areWritesEnabled(targetEnv);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHelp source="ops-desk" notes={HELP} />
      <OpsDeskPanel
        employerId={employerId}
        initialEmployee={query.employee}
        initialFeature={query.feature}
        writesEnabled={writesEnabled}
        targetEnv={targetEnv}
      />
    </div>
  );
}
