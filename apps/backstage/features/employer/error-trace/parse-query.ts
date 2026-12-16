export type ErrorTraceQuery = {
  employee: string | null;
};

export type ErrorTraceSearchParams = {
  employee?: string;
};

export function parseErrorTraceQuery(input: ErrorTraceSearchParams): ErrorTraceQuery {
  const employee = input.employee?.trim() || null;
  return {
    employee: employee && employee.length <= 50 ? employee : employee?.slice(0, 50) ?? null,
  };
}

export function errorTraceHref(
  employerId: number,
  query: ErrorTraceQuery = { employee: null },
): string {
  const params = new URLSearchParams();
  if (query.employee) {
    params.set("employee", query.employee);
  }
  const search = params.toString();
  return search
    ? `/employers/${employerId}/error-trace?${search}`
    : `/employers/${employerId}/error-trace`;
}
