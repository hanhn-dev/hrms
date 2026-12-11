import { Suspense } from "react";
import { ConsoleQuickSearch } from "@/features/console/quick-search";
import { BackToMainButton } from "@/features/employer/picker/back-to-main-button";
import { DbsEntryButton } from "@/features/employer/picker/dbs-entry-button";
import {
  PickerEmployersSlot,
  PickerHealthSlot,
  PickerOverviewSlot,
} from "@/features/employer/picker/picker-slots";
import { getSelectedEnvironment } from "@/shared/db";
import { listConfiguredEnvironments } from "@/shared/db/environments";
import { EnvironmentSelect } from "@/shared/ui/environment-select";
import { PageHeader } from "@/shared/ui/page-header";
import { SectionFallback } from "@/shared/ui/section-fallback";
import { SignOutButton } from "@/shared/ui/sign-out-button";
import { Text } from "@/shared/ui/antd-rsc";

export async function EmployerPickerScreen({
  userName,
  page,
  pageSize,
  search,
}: {
  userName: string;
  page: number;
  pageSize: number;
  search: string;
}): Promise<React.JSX.Element> {
  const environment = await getSelectedEnvironment();
  const environments = listConfiguredEnvironments();

  return (
    <div className="h-screen overflow-y-auto lg:overflow-hidden">
      <div className="mx-auto flex min-h-full max-w-[1680px] flex-col p-6 lg:h-full lg:min-h-0">
        <PageHeader
          title="HRMS overview"
          notes={[
            {
              id: "modules-features",
              type: "info",
              title: "How modules and features are counted",
              description:
                "A module is an active row in THrmsModules. A feature is a leaf screen of the template menu (employer 0) linked to a module in TModuleMenuMapping. A feature linked to two modules counts once in the total and in each module row. Screens not linked to any active module are counted separately.",
            },
            {
              id: "adoption",
              type: "info",
              title: "How adoption is counted",
              description:
                "An active employer has a module when its root employer has an active TEmployerModule row for it, the same rule the HRMS menu uses. Employee status comes from TEmployee.IsActive: Y is active, P is pending creation, anything else is inactive.",
            },
          ]}
          extra={
            <div className="flex flex-wrap items-center gap-3">
              <Suspense
                fallback={
                  <span className="inline-block h-6 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
                }
              >
                <PickerHealthSlot environment={environment} />
              </Suspense>
              <BackToMainButton />
              <DbsEntryButton />
              <Text type="secondary">{userName}</Text>
              <EnvironmentSelect environment={environment} environments={environments} />
              <SignOutButton />
            </div>
          }
        />
        <ConsoleQuickSearch />
        <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row">
          <aside className="h-[32rem] shrink-0 lg:h-full lg:w-[340px]">
            <Suspense fallback={<SectionFallback title="Employers" />}>
              <PickerEmployersSlot page={page} pageSize={pageSize} search={search} />
            </Suspense>
          </aside>
          <main className="min-w-0 flex-1 lg:overflow-y-auto lg:pr-2">
            <Suspense fallback={<SectionFallback title="HRMS overview" />}>
              <PickerOverviewSlot environment={environment} />
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  );
}
