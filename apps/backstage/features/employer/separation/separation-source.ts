import { listHref } from "@/shared/list-query";

export const SEPARATION_TABS = [
  "resignations",
  "terminations",
  "clearance",
  "fnf",
  "deactivations",
  "config",
] as const;

export type SeparationTab = (typeof SEPARATION_TABS)[number];

export const SEPARATION_STATUSES = [
  "all",
  "pending",
  "approved",
  "rejected",
  "pullback",
  "closed",
  "none",
] as const;

export type SeparationStatusFilter = (typeof SEPARATION_STATUSES)[number];

export function parseSeparationTab(value: string | undefined): SeparationTab {
  const raw = value?.trim().toLowerCase() ?? "";
  if ((SEPARATION_TABS as readonly string[]).includes(raw)) {
    return raw as SeparationTab;
  }
  return "resignations";
}

export function parseSeparationStatus(value: string | undefined): SeparationStatusFilter {
  const raw = value?.trim().toLowerCase() ?? "";
  if ((SEPARATION_STATUSES as readonly string[]).includes(raw)) {
    return raw as SeparationStatusFilter;
  }
  return "all";
}

export function separationHref(
  employerId: number,
  query: {
    tab?: SeparationTab;
    page?: number;
    pageSize?: number;
    q?: string | null;
    status?: string | null;
  } = {},
): string {
  const tab = query.tab ?? "resignations";
  return listHref(
    `/employers/${employerId}/separation`,
    { page: query.page, pageSize: query.pageSize, q: query.q },
    {
      tab: tab === "resignations" ? null : tab,
      status: query.status && query.status !== "all" ? query.status : null,
    },
  );
}

export function resignationStageLabel(stage: string): string {
  switch (stage) {
    case "pending":
      return "Pending";
    case "rejected":
      return "Rejected";
    case "pullback":
      return "Pullback";
    case "serving-notice":
      return "Approved, serving notice";
    case "lwd-reached":
      return "LWD reached, still active";
    case "closed":
      return "Closed";
    case "inactive":
      return "Employee inactive";
    case "initiated":
      return "Termination initiated";
    default:
      return "Unknown";
  }
}

export function resignationStageColor(stage: string): string {
  switch (stage) {
    case "pending":
    case "initiated":
      return "gold";
    case "rejected":
      return "red";
    case "pullback":
      return "purple";
    case "serving-notice":
      return "blue";
    case "lwd-reached":
      return "orange";
    default:
      return "default";
  }
}

export function clearanceStatusLabel(status: string | null | undefined): string {
  const value = status?.trim().toUpperCase() ?? "";
  if (value === "P") return "Pending";
  if (value === "C") return "Cleared";
  if (value === "R") return "Rejected";
  if (value === "I") return "Initiated";
  return value === "" ? "—" : value;
}

export function workflowStatusLabel(status: string | null | undefined): string {
  const value = status?.trim().toUpperCase() ?? "";
  if (value === "P") return "Pending";
  if (value === "C") return "Approved";
  if (value === "R") return "Rejected";
  if (value === "B") return "Pulled back";
  return value === "" ? "—" : value;
}
