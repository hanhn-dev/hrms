import { SeparationDetailScreen } from "@/features/employer/separation";
import { parsePositiveInt } from "@/shared/routing";

export default async function SeparationTerminationPage({
  params,
}: {
  params: Promise<{ employerId: string; terminationDetailId: string }>;
}): Promise<React.JSX.Element> {
  const { employerId, terminationDetailId } = await params;
  return (
    <SeparationDetailScreen
      employerId={parsePositiveInt(employerId)}
      kind="termination"
      caseId={parsePositiveInt(terminationDetailId)}
    />
  );
}
