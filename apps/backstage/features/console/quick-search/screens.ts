import { fuzzyTextMatch } from "@/features/console/quick-search/fuzzy";

/** Employer used for Screens hits on HRMS overview when no employer context exists. */
export const OVERVIEW_SCREEN_EMPLOYER_ID = 10;

export type ConsoleScreen = {
  label: string;
  suffix: string;
  keywords: readonly string[];
};

export const CONSOLE_SCREENS: readonly ConsoleScreen[] = [
  { label: "Employer", suffix: "", keywords: ["employer", "overview", "settings"] },
  { label: "Employees", suffix: "/employees", keywords: ["employees", "employee"] },
  { label: "Ops Desk", suffix: "/ops-desk", keywords: ["ops desk", "ops", "reproduce", "graylog", "troubleshoot"] },
  { label: "Incident Trace", suffix: "/incident-trace", keywords: ["incident trace", "incident"] },
  {
    label: "Error Trace",
    suffix: "/error-trace",
    keywords: ["error trace", "error", "client error", "reproduce error", "stack"],
  },
  { label: "Features", suffix: "/features", keywords: ["features", "feature", "feature desk"] },
  { label: "Roles", suffix: "/roles", keywords: ["roles", "role"] },
  { label: "Menu", suffix: "/menu", keywords: ["menu"] },
  { label: "Fields", suffix: "/fields", keywords: ["fields", "field"] },
  { label: "Master Data", suffix: "/master-data", keywords: ["master data", "master"] },
  { label: "Data Fix", suffix: "/data-fix", keywords: ["data fix", "datafix"] },
  { label: "Workflows", suffix: "/workflows", keywords: ["workflows", "workflow"] },
  { label: "Separation", suffix: "/separation", keywords: ["separation", "resignation", "terminations"] },
  { label: "Email Triggers", suffix: "/email-triggers", keywords: ["email triggers", "email"] },
  { label: "Notifications", suffix: "/notifications", keywords: ["notifications", "notification"] },
  { label: "Bulk Uploads", suffix: "/uploads", keywords: ["bulk uploads", "uploads", "upload"] },
  { label: "Inspector", suffix: "/inspector", keywords: ["inspector"] },
  { label: "Logs", suffix: "/logs", keywords: ["logs", "log"] },
];

export function matchingConsoleScreens(query: string): ConsoleScreen[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) {
    return [];
  }
  return CONSOLE_SCREENS.filter((screen) => {
    const label = screen.label.toLowerCase();
    if (label.includes(needle) || needle.includes(label) || fuzzyTextMatch(needle, label)) {
      return true;
    }
    return screen.keywords.some(
      (keyword) =>
        keyword === needle ||
        keyword.includes(needle) ||
        needle.includes(keyword) ||
        fuzzyTextMatch(needle, keyword),
    );
  });
}

export function screenEmployerIds(
  employerIds: readonly number[],
  limit = 5,
): number[] {
  const seen = new Set<number>();
  const ids: number[] = [];
  for (const id of employerIds) {
    if (!Number.isInteger(id) || id < 0 || seen.has(id)) {
      continue;
    }
    seen.add(id);
    ids.push(id);
    if (ids.length >= limit) {
      break;
    }
  }
  return ids;
}
