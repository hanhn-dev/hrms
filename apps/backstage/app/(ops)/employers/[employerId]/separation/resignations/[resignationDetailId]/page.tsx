import { SeparationDetailScreen } from "@/features/employer/separation";
import { parsePositiveInt } from "@/shared/routing";

export default async function SeparationResignationPage({
  params,
}: {
  params: Promise<{ employerId: string; resignationDetailId: string }>;
}): Promise<React.JSX.Element> {
  const { employerId, resignationDetailId } = await params;
  return (
    <SeparationDetailScreen
      employerId={parsePositiveInt(employerId)}
      kind="resignation"
      caseId={parsePositiveInt(resignationDetailId)}
    />
  );
}
