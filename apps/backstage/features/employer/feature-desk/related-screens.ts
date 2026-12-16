export type RelatedScreen = {
  label: string;
  href: string;
};

export function relatedConsoleScreens(input: {
  employerId: number;
  slug: string;
  menu: string;
  employee?: string | null;
}): RelatedScreen[] {
  const base = `/employers/${input.employerId}`;
  const employee = input.employee?.trim() || null;
  const employeeBase = employee
    ? `${base}/employees/${encodeURIComponent(employee)}`
    : null;
  const slug = input.slug.toLowerCase();
  const menu = input.menu;
  const links: RelatedScreen[] = [];

  function add(label: string, href: string): void {
    if (!links.some((item) => item.href === href)) {
      links.push({ label, href });
    }
  }

  if (menu === "Leave & Attendance" || slug.includes("leave")) {
    if (employeeBase) {
      add("Leave balances", `${employeeBase}/leave`);
    } else {
      add("Employees", `${base}/employees`);
    }
    add("Workflows", `${base}/workflows`);
  }
  if (menu === "My Details" || slug.includes("my-details")) {
    if (employeeBase) {
      add("Sections", `${employeeBase}/sections`);
      add("History", `${employeeBase}/history`);
      add("Change requests", `${employeeBase}/change-requests`);
    }
    add("Fields", `${base}/fields`);
  }
  if (slug.includes("access-right") || slug.includes("permission") || menu === "Admin Configuration" && slug.includes("access")) {
    add("Roles", `${base}/roles`);
    if (employeeBase) {
      add("Employee access", `${employeeBase}/access`);
    }
  }
  if (slug.includes("workflow")) {
    add("Workflows", `${base}/workflows`);
  }
  if (slug.includes("menu")) {
    add("Menu", `${base}/menu`);
  }
  if (slug.includes("field")) {
    add("Fields", `${base}/fields`);
  }
  if (
    slug.includes("upload") ||
    slug.includes("import") ||
    slug.includes("bulk")
  ) {
    add("Bulk Uploads", `${base}/uploads`);
  }
  if (slug.includes("customer-config") || slug.includes("customer-license")) {
    add("Employer settings", base);
  }
  if (menu === "Separation" || slug.startsWith("separation/")) {
    add("Separation", `${base}/separation`);
    if (employeeBase) {
      add("Employee separation", `${employeeBase}/separation`);
    }
  }
  if (slug.includes("notification") || slug.includes("email")) {
    add("Notifications", `${base}/notifications`);
    add("Email Triggers", `${base}/email-triggers`);
  }
  if (slug.includes("authentication") || slug.includes("login") || slug.includes("disable-user")) {
    if (employeeBase) {
      add("Login", `${employeeBase}/login`);
    } else {
      add("Employees", `${base}/employees`);
    }
  }
  add("Ops Desk", opsDeskRelatedHref(input.employerId, employee));
  add("Error Trace", `${base}/error-trace`);
  add("Logs", `${base}/logs`);
  add("Inspector", `${base}/inspector`);
  return links;
}

export function opsDeskRelatedHref(
  employerId: number,
  employee?: string | null,
): string {
  const params = new URLSearchParams();
  if (employee?.trim()) {
    params.set("employee", employee.trim());
  }
  const search = params.toString();
  return search
    ? `/employers/${employerId}/ops-desk?${search}`
    : `/employers/${employerId}/ops-desk`;
}

export function incidentTraceHref(
  employerId: number,
  employee?: string | null,
): string {
  const params = new URLSearchParams();
  if (employee?.trim()) {
    params.set("employee", employee.trim());
  }
  const search = params.toString();
  return search
    ? `/employers/${employerId}/incident-trace?${search}`
    : `/employers/${employerId}/incident-trace`;
}
