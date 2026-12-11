import { Suspense } from "react";
import { IncidentTraceForm } from "@/features/employer/incident-trace/incident-trace-form";
import { IncidentTraceSlot } from "@/features/employer/incident-trace/incident-trace-slots";
import type { IncidentTraceQuery } from "@/features/employer/incident-trace/parse-query";
import { SectionFallback } from "@/shared/ui";
import { PageHelp } from "@/shared/ui/shell-header-context";

const HELP = [
  {
    id: "replica",
    type: "info" as const,
    title: "Investigate production on REPLICA",
    description:
      "Switch the environment to REPLICA before tracing a production incident. Checks are read-only and never write.",
  },
  {
    id: "packs",
    type: "info" as const,
    title: "Primitives always run",
    description:
      "Subject resolve, recent errors, value-search, environment compare, and a guarded SELECT starter run for every trace. Feature packs add access, login, workflows, uploads, leave, fields, settings, menu, and My Details checks.",
  },
  {
    id: "filter",
    type: "info" as const,
    title: "Feature filter",
    description:
      "Leave Feature on All to run every applicable pack. A specific feature keeps primitives and that pack. An unknown feature still returns primitives.",
  },
  {
    id: "handoff",
    type: "info" as const,
    title: "Deep links",
    description:
      "Findings link to existing screens such as Login, Leave, Workflows, Inspector, and Data Builder Studio. Copy places the handoff value or SELECT on the clipboard.",
  },
];

export function IncidentTraceScreen({
  employerId,
  query,
}: {
  employerId: number;
  query: IncidentTraceQuery;
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHelp source="incident-trace" notes={HELP} />
      <IncidentTraceForm employerId={employerId} query={query} />
      <Suspense fallback={<SectionFallback title="Incident Trace" />}>
        <IncidentTraceSlot employerId={employerId} query={query} />
      </Suspense>
    </div>
  );
}
