import {
  parseSeparationStatus,
  parseSeparationTab,
  SeparationScreen,
} from "@/features/employer/separation";
import { readListPage, readListPageSize, readListSearch } from "@/shared/list-query";
import { parsePositiveInt } from "@/shared/routing";

export default async function SeparationPage({
  params,
  searchParams,
}: {
  params: Promise<{ employerId: string }>;
  searchParams: Promise<{
    tab?: string;
    page?: string;
    pageSize?: string;
    q?: string;
    status?: string;
  }>;
}): Promise<React.JSX.Element> {
  const [{ employerId }, query] = await Promise.all([params, searchParams]);
  return (
    <SeparationScreen
      employerId={parsePositiveInt(employerId)}
      page={readListPage(query.page)}
      pageSize={readListPageSize(query.pageSize)}
      search={readListSearch(query.q)}
      status={parseSeparationStatus(query.status)}
      tab={parseSeparationTab(query.tab)}
    />
  );
}
