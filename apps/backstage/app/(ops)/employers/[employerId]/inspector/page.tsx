import { InspectorScreen } from "@/features/employer/inspector";
import { parsePositiveInt } from "@/shared/routing";

export default async function InspectorPage({
  params,
  searchParams,
}: {
  params: Promise<{ employerId: string }>;
  searchParams: Promise<{ tab?: string; value?: string }>;
}): Promise<React.JSX.Element> {
  const [{ employerId }, query] = await Promise.all([params, searchParams]);
  return (
    <InspectorScreen
      employerId={parsePositiveInt(employerId)}
      initialTab={query.tab}
      initialValue={query.value}
    />
  );
}
