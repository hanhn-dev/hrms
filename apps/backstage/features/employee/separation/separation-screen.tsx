import { Suspense } from "react";
import {
  EmployeeSeparationHistorySlot,
  EmployeeSeparationProfileSlot,
  EmployeeSeparationRelatedSlot,
} from "@/features/employee/separation/separation-slots";
import { Employee360Nav, SectionFallback } from "@/shared/ui";

export function EmployeeSeparationScreen({
  employerId,
  employmentNumber,
}: {
  employerId: number;
  employmentNumber: string;
}): React.JSX.Element {
  return (
    <>
      <Employee360Nav employerId={employerId} employmentNumber={employmentNumber} />
      <div className="flex flex-col gap-4">
        <Suspense fallback={<SectionFallback title="Exit status" />}>
          <EmployeeSeparationProfileSlot
            employerId={employerId}
            employmentNumber={employmentNumber}
          />
        </Suspense>
        <Suspense fallback={<SectionFallback title="Separation history" />}>
          <EmployeeSeparationHistorySlot
            employerId={employerId}
            employmentNumber={employmentNumber}
          />
        </Suspense>
        <Suspense fallback={<SectionFallback title="Clearance and blockers" />}>
          <EmployeeSeparationRelatedSlot
            employerId={employerId}
            employmentNumber={employmentNumber}
          />
        </Suspense>
      </div>
    </>
  );
}
