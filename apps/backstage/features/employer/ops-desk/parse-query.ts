export type OpsDeskQuery = {
  employee: string | null;
  feature: string | null;
};

export type OpsDeskSearchParams = {
  employee?: string;
  feature?: string;
};

export function parseOpsDeskQuery(input: OpsDeskSearchParams): OpsDeskQuery {
  const employee = input.employee?.trim() || null;
  const feature = input.feature?.trim().toLowerCase() || null;
  return {
    employee: employee && employee.length <= 50 ? employee : employee?.slice(0, 50) ?? null,
    feature,
  };
}

export function opsDeskHref(
  employerId: number,
  query: OpsDeskQuery,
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
    ? `/employers/${employerId}/ops-desk?${search}`
    : `/employers/${employerId}/ops-desk`;
}
