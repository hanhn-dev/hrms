import { Suspense } from "react";
import {
  SeparationApproversSlot,
  SeparationBlacklistSlot,
  SeparationBlockersSlot,
  SeparationClearanceSlot,
  SeparationDeactivationSlot,
  SeparationFnfSlot,
  SeparationHeaderSlot,
  SeparationHistorySlot,
  SeparationInterviewSlot,
  SeparationWorkflowSlot,
} from "@/features/employer/separation/separation-detail-slots";
import { SectionFallback } from "@/shared/ui/section-fallback";
import { PageHelp } from "@/shared/ui/shell-header-context";

export function SeparationDetailScreen({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <PageHelp
        source="separation"
        notes={[
          {
            id: "separation-case",
            type: "info",
            title: "Read-only case",
            description:
              "Approvers, workflow, clearance, exit interview, deactivation, F&F, blacklist, blockers, and history are stored rows for this case.",
          },
        ]}
      />
      <Suspense fallback={<SectionFallback title="Case" />}>
        <SeparationHeaderSlot employerId={employerId} kind={kind} caseId={caseId} />
      </Suspense>
      {kind === "resignation" ? (
        <Suspense fallback={<SectionFallback title="Approver decisions" />}>
          <SeparationApproversSlot employerId={employerId} caseId={caseId} />
        </Suspense>
      ) : null}
      <Suspense fallback={<SectionFallback title="Workflow" />}>
        <SeparationWorkflowSlot employerId={employerId} kind={kind} caseId={caseId} />
      </Suspense>
      <Suspense fallback={<SectionFallback title="Clearance activities" />}>
        <SeparationClearanceSlot employerId={employerId} kind={kind} caseId={caseId} />
      </Suspense>
      <Suspense fallback={<SectionFallback title="Exit interview" />}>
        <SeparationInterviewSlot employerId={employerId} kind={kind} caseId={caseId} />
      </Suspense>
      <Suspense fallback={<SectionFallback title="Deactivation" />}>
        <SeparationDeactivationSlot employerId={employerId} kind={kind} caseId={caseId} />
      </Suspense>
      <Suspense fallback={<SectionFallback title="Full and final" />}>
        <SeparationFnfSlot employerId={employerId} kind={kind} caseId={caseId} />
      </Suspense>
      <Suspense fallback={<SectionFallback title="Blacklist" />}>
        <SeparationBlacklistSlot employerId={employerId} kind={kind} caseId={caseId} />
      </Suspense>
      <Suspense fallback={<SectionFallback title="Deactivation blockers" />}>
        <SeparationBlockersSlot employerId={employerId} kind={kind} caseId={caseId} />
      </Suspense>
      <Suspense fallback={<SectionFallback title="Case history" />}>
        <SeparationHistorySlot employerId={employerId} kind={kind} caseId={caseId} />
      </Suspense>
    </div>
  );
}
