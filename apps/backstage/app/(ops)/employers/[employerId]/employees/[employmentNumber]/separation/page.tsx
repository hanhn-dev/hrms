import { EmployeeSeparationScreen } from "@/features/employee/separation";
import { parsePositiveInt } from "@/shared/routing";

export default async function EmployeeSeparationPage({
  params,
}: {
  params: Promise<{ employerId: string; employmentNumber: string }>;
}): Promise<React.JSX.Element> {
  const { employerId, employmentNumber } = await params;
  return (
    <EmployeeSeparationScreen
      employerId={parsePositiveInt(employerId)}
      employmentNumber={decodeURIComponent(employmentNumber)}
    />
  );
}
