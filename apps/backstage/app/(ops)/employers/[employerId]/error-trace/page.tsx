import {
  ErrorTraceScreen,
  parseErrorTraceQuery,
  type ErrorTraceSearchParams,
} from "@/features/employer/error-trace";
import { parsePositiveInt } from "@/shared/routing";

export default async function ErrorTracePage({
  params,
  searchParams,
}: {
  params: Promise<{ employerId: string }>;
  searchParams: Promise<ErrorTraceSearchParams>;
}): Promise<React.JSX.Element> {
  const [{ employerId }, query] = await Promise.all([params, searchParams]);
  return (
    <ErrorTraceScreen
      employerId={parsePositiveInt(employerId)}
      query={parseErrorTraceQuery(query)}
    />
  );
}
