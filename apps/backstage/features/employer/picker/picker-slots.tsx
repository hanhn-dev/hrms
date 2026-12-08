import { captureQueryScript } from "@hrms/db";
import { Alert } from "antd";
import { EmployerSidebar } from "@/features/employer/picker/employer-sidebar";
import { OverviewPanel } from "@/features/employer/picker/overview-panel";
import {
  getDatabaseHealth,
  getHrmsOverview,
  listEmployers,
} from "@/features/employer/picker/queries";

export async function PickerHealthSlot({
  environment,
}: {
  environment: string;
}): Promise<React.JSX.Element> {
  const health = await getDatabaseHealth();
  if (health.ok) {
    return (
      <span
        className="inline-flex items-center gap-2 rounded-full border border-emerald-300/60 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300"
        title={`Connected to ${health.database} (${environment})`}
      >
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
        </span>
        {health.database}
      </span>
    );
  }
  return (
    <Alert
      showIcon
      type="error"
      title="Database is not reachable"
      description={health.error}
    />
  );
}

export async function PickerOverviewSlot({
  environment,
}: {
  environment: string;
}): Promise<React.JSX.Element> {
  let loaded: Awaited<ReturnType<typeof loadOverview>> | null = null;
  let description = "Could not load the HRMS overview.";
  try {
    loaded = await loadOverview();
  } catch (error) {
    description = error instanceof Error ? error.message : description;
  }
  if (loaded == null) {
    return (
      <Alert
        className="mb-6"
        showIcon
        type="error"
        title="Could not load the HRMS overview"
        description={description}
      />
    );
  }
  return (
    <OverviewPanel
      environment={environment}
      queryScript={loaded.script}
      summary={loaded.result.summary}
      totals={loaded.result.totals}
    />
  );
}

function loadOverview() {
  return captureQueryScript(() => getHrmsOverview());
}

export async function PickerEmployersSlot({
  page,
  pageSize,
  search,
}: {
  page: number;
  pageSize: number;
  search: string;
}): Promise<React.JSX.Element> {
  let employers: Awaited<ReturnType<typeof listEmployers>> | null = null;
  let queryScript = "";
  let description: string | null = null;
  try {
    const loaded = await captureQueryScript(() => listEmployers({ page, pageSize, q: search }));
    employers = loaded.result;
    queryScript = loaded.script;
  } catch (error) {
    description = error instanceof Error ? error.message : "Could not load employers.";
  }
  if (employers == null) {
    return (
      <Alert
        showIcon
        type="error"
        title="Could not load employers"
        description={description ?? "Could not load employers."}
      />
    );
  }
  return (
    <EmployerSidebar
      employers={employers.rows}
      page={employers.page}
      pageSize={employers.pageSize}
      queryScript={queryScript}
      search={search}
      total={employers.totalCount}
    />
  );
}
