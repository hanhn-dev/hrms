import {
  OpsDeskScreen,
  parseOpsDeskQuery,
  type OpsDeskSearchParams,
} from "@/features/employer/ops-desk";
import { parsePositiveInt } from "@/shared/routing";

export default async function OpsDeskPage({
  params,
  searchParams,
}: {
  params: Promise<{ employerId: string }>;
  searchParams: Promise<OpsDeskSearchParams>;
}): Promise<React.JSX.Element> {
  const [{ employerId }, query] = await Promise.all([params, searchParams]);
  return (
    <OpsDeskScreen
      employerId={parsePositiveInt(employerId)}
      query={parseOpsDeskQuery(query)}
    />
  );
}
