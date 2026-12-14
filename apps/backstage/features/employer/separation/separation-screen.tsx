import { Suspense } from "react";
import { SeparationTabBar } from "@/features/employer/separation/separation-panel";
import { SeparationTabSlot } from "@/features/employer/separation/separation-slots";
import type {
  SeparationStatusFilter,
  SeparationTab,
} from "@/features/employer/separation/separation-source";
import { SectionFallback } from "@/shared/ui/section-fallback";
import { PageHelp } from "@/shared/ui/shell-header-context";

const TAB_TITLE: Record<SeparationTab, string> = {
  resignations: "Resignations",
  terminations: "Terminations",
  clearance: "Clearance",
  fnf: "F&F",
  deactivations: "Deactivations",
  config: "Configuration",
};

export function SeparationScreen({
  employerId,
  tab,
  page,
  pageSize,
  search,
  status,
}: {
  employerId: number;
  tab: SeparationTab;
  page: number;
  pageSize: number;
  search: string | null;
  status: SeparationStatusFilter;
}): React.JSX.Element {
  return (
    <>
      <PageHelp
        source="separation"
        notes={[
          {
            id: "separation-read",
            type: "info",
            title: "Stored Separation tables",
            description:
              "This page reads resignation, termination, clearance, F&F, deactivation, and configuration rows for the employer. A blank resignation status is stored as null and is shown as a dash. Closed means IsResignationClose or IsTerminationClose is set.",
          },
        ]}
      />
      <SeparationTabBar employerId={employerId} tab={tab} pageSize={pageSize} status={status}>
        <Suspense fallback={<SectionFallback title={TAB_TITLE[tab]} />}>
          <SeparationTabSlot
            employerId={employerId}
            page={page}
            pageSize={pageSize}
            search={search}
            status={status}
            tab={tab}
          />
        </Suspense>
      </SeparationTabBar>
    </>
  );
}
