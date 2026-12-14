export const INCIDENT_FEATURES = [
  { value: "all", label: "All" },
  { value: "access", label: "Access" },
  { value: "login", label: "Login" },
  { value: "workflows", label: "Workflows" },
  { value: "uploads", label: "Uploads" },
  { value: "leave", label: "Leave" },
  { value: "fields", label: "Fields" },
  { value: "settings", label: "Settings" },
  { value: "menu", label: "Menu" },
  { value: "my-details", label: "My Details" },
  { value: "separation", label: "Separation" },
] as const;

export type IncidentTraceQuery = {
  employee: string | null;
  feature: string;
};

export type IncidentTraceSearchParams = {
  employee?: string;
  feature?: string;
};

export function parseIncidentTraceQuery(
  input: IncidentTraceSearchParams,
): IncidentTraceQuery {
  const employee = input.employee?.trim() || null;
  const featureRaw = input.feature?.trim().toLowerCase() || "all";
  const known = INCIDENT_FEATURES.some((item) => item.value === featureRaw);
  return {
    employee: employee && employee.length <= 50 ? employee : employee?.slice(0, 50) ?? null,
    feature: known ? featureRaw : featureRaw || "all",
  };
}

export function incidentTraceHref(
  employerId: number,
  query: IncidentTraceQuery,
): string {
  const params = new URLSearchParams();
  if (query.employee) {
    params.set("employee", query.employee);
  }
  if (query.feature && query.feature !== "all") {
    params.set("feature", query.feature);
  }
  const search = params.toString();
  return search
    ? `/employers/${employerId}/incident-trace?${search}`
    : `/employers/${employerId}/incident-trace`;
}
