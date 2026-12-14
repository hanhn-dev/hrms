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

export const SEPARATION_TABS = [
  "resignations",
  "terminations",
  "clearance",
  "fnf",
  "deactivations",
  "config",
] as const;

export type SeparationTab = (typeof SEPARATION_TABS)[number];

export const SEPARATION_CHILD_CAP = 100;

export type SeparationStage =
  | "pending"
  | "rejected"
  | "pullback"
  | "serving-notice"
  | "lwd-reached"
  | "closed"
  | "inactive"
  | "initiated"
  | "unknown";

export function parseSeparationStatus(
  value: string | null | undefined,
): SeparationStatusFilter {
  const raw = value?.trim().toLowerCase() ?? "";
  if ((SEPARATION_STATUSES as readonly string[]).includes(raw)) {
    return raw as SeparationStatusFilter;
  }
  return "all";
}

export function parseSeparationTab(value: string | null | undefined): SeparationTab {
  const raw = value?.trim().toLowerCase() ?? "";
  if ((SEPARATION_TABS as readonly string[]).includes(raw)) {
    return raw as SeparationTab;
  }
  return "resignations";
}

export function resignationStatusLabel(status: string | null | undefined): string {
  const value = status?.trim() ?? "";
  return value === "" ? "—" : value;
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

export function resignationStage(input: {
  approveStatus: string | null;
  isClosed: boolean;
  lastWorkingDate: string | null;
  employeeActive: string | boolean | null;
  now?: Date;
}): SeparationStage {
  const status = input.approveStatus?.trim() ?? "";
  if (input.isClosed) {
    return "closed";
  }
  if (isInactive(input.employeeActive) && status === "Approved") {
    return "inactive";
  }
  if (status === "Pending") return "pending";
  if (status === "Rejected") return "rejected";
  if (status === "Pullback") return "pullback";
  if (status === "Approved") {
    if (input.lastWorkingDate == null || input.lastWorkingDate === "") {
      return "serving-notice";
    }
    const lwd = new Date(input.lastWorkingDate);
    const now = input.now ?? new Date();
    if (!Number.isNaN(lwd.getTime()) && lwd.getTime() <= startOfUtcDay(now)) {
      return "lwd-reached";
    }
    return "serving-notice";
  }
  return status === "" ? "unknown" : "unknown";
}

export function terminationStage(input: {
  approveStatus: string | null;
  isClosed: boolean;
  lastWorkingDate: string | null;
  employeeActive: string | boolean | null;
  now?: Date;
}): SeparationStage {
  if (input.isClosed) {
    return "closed";
  }
  const status = input.approveStatus?.trim() ?? "";
  if (status === "Pullback") {
    return "pullback";
  }
  if (isInactive(input.employeeActive) && status !== "") {
    return "inactive";
  }
  if (status === "Initiated" || status === "") {
    if (input.lastWorkingDate) {
      const lwd = new Date(input.lastWorkingDate);
      const now = input.now ?? new Date();
      if (!Number.isNaN(lwd.getTime()) && lwd.getTime() <= startOfUtcDay(now)) {
        return "lwd-reached";
      }
    }
    return status === "Initiated" ? "initiated" : "unknown";
  }
  return "unknown";
}

export function separationStageLabel(stage: SeparationStage): string {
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

export function separationStageColor(stage: SeparationStage): string {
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
    case "closed":
    case "inactive":
      return "default";
    default:
      return "default";
  }
}

export function pullbackStateLabel(input: {
  workflowStatus: string | null;
  caseStatus: string | null;
}): string | null {
  const workflow = input.workflowStatus?.trim().toUpperCase() ?? "";
  if (workflow === "C") return "Approved";
  if (workflow === "P") return "Pending";
  if (workflow === "R") return "Declined";
  if (workflow === "" && input.caseStatus?.trim() === "Pullback") {
    return "Approved";
  }
  return null;
}

function isInactive(value: string | boolean | null): boolean {
  if (value === false) return true;
  if (typeof value === "string") {
    return value.trim().toUpperCase() === "N";
  }
  return false;
}

function startOfUtcDay(value: Date): number {
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}
