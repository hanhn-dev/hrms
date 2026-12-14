"use client";

import { Tabs } from "antd";
import { useRouter } from "next/navigation";
import {
  separationHref,
  type SeparationStatusFilter,
  type SeparationTab,
} from "@/features/employer/separation/separation-source";

const TAB_LABEL: Record<SeparationTab, string> = {
  resignations: "Resignations",
  terminations: "Terminations",
  clearance: "Clearance",
  fnf: "F&F",
  deactivations: "Deactivations",
  config: "Configuration",
};

export function SeparationTabBar({
  employerId,
  tab,
  pageSize,
  status,
  children,
}: {
  employerId: number;
  tab: SeparationTab;
  pageSize: number;
  status: SeparationStatusFilter;
  children: React.ReactNode;
}): React.JSX.Element {
  const router = useRouter();
  return (
    <Tabs
      activeKey={tab}
      destroyOnHidden
      onChange={(next) => {
        router.push(
          separationHref(employerId, {
            tab: next as SeparationTab,
            page: 1,
            pageSize,
            status,
          }),
        );
      }}
      items={(Object.keys(TAB_LABEL) as SeparationTab[]).map((key) => ({
        key,
        label: TAB_LABEL[key],
        children: tab === key ? children : null,
      }))}
    />
  );
}
