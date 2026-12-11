import {
  IncidentTraceScreen,
  parseIncidentTraceQuery,
  type IncidentTraceSearchParams,
} from "@/features/employer/incident-trace";
import { parsePositiveInt } from "@/shared/routing";

export default async function IncidentTracePage({
  params,
  searchParams,
}: {
  params: Promise<{ employerId: string }>;
  searchParams: Promise<IncidentTraceSearchParams>;
}): Promise<React.JSX.Element> {
  const [{ employerId }, query] = await Promise.all([params, searchParams]);
  return (
    <IncidentTraceScreen
      employerId={parsePositiveInt(employerId)}
      query={parseIncidentTraceQuery(query)}
    />
  );
}
