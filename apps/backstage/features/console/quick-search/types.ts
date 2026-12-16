export type ConsoleSearchGroup =
  | "employees"
  | "related"
  | "employers"
  | "screens"
  | "pages"
  | "roles"
  | "workflows"
  | "fields"
  | "uploads"
  | "changeRequests"
  | "separations"
  | "features";

export type ConsoleSearchHit = {
  id: string;
  group: ConsoleSearchGroup;
  title: string;
  subtitle: string;
  href: string;
  employerId: number | null;
};

export const CONSOLE_SEARCH_GROUP_LABELS: Record<ConsoleSearchGroup, string> = {
  employees: "Employees",
  related: "Related pages",
  employers: "Employers",
  screens: "Screens",
  pages: "Pages",
  roles: "Roles",
  workflows: "Workflows",
  fields: "Fields",
  uploads: "Uploads",
  changeRequests: "Change requests",
  separations: "Separation",
  features: "Features",
};

export const CONSOLE_SEARCH_GROUP_ORDER: readonly ConsoleSearchGroup[] = [
  "employees",
  "related",
  "employers",
  "screens",
  "pages",
  "roles",
  "workflows",
  "fields",
  "uploads",
  "changeRequests",
  "separations",
  "features",
];
