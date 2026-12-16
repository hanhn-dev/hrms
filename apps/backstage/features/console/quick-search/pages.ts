import { fuzzyTextMatch } from "@/features/console/quick-search/fuzzy";
import {
  accountLinksForRoles,
  accountMenuLinks,
} from "@/shared/ui/account-menu-links";

export type AppPage = {
  label: string;
  href: string;
  keywords: readonly string[];
};

const PAGE_KEYWORDS: Record<string, readonly string[]> = {
  "/employers": ["employers", "console", "home", "overview"],
  "/docs": ["docs", "documentation", "guides"],
  "/wiki": ["wiki"],
  "/dbs": ["dbs", "data builder", "studio", "data builder studio"],
  "/azure": ["azure", "devops", "azure devops"],
  "/outlook": ["outlook", "mail", "email"],
  "/flows": ["flows", "flow"],
  "/settings": ["settings", "setting"],
};

export const APP_PAGES: readonly AppPage[] = accountMenuLinks.map((link) => ({
  label: link.label,
  href: link.href,
  keywords: PAGE_KEYWORDS[link.href] ?? [],
}));

export function matchingAppPages(
  query: string,
  roles: readonly string[],
): AppPage[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) {
    return [];
  }
  const allowed = new Set(accountLinksForRoles(roles).map((link) => link.href));
  return APP_PAGES.filter((page) => {
    if (!allowed.has(page.href)) {
      return false;
    }
    const label = page.label.toLowerCase();
    if (label.includes(needle) || needle.includes(label) || fuzzyTextMatch(needle, label)) {
      return true;
    }
    return page.keywords.some(
      (keyword) =>
        keyword === needle ||
        keyword.includes(needle) ||
        needle.includes(keyword) ||
        fuzzyTextMatch(needle, keyword),
    );
  });
}
