import {
  CONSOLE_SEARCH_GROUP_ORDER,
  type ConsoleSearchHit,
} from "@/features/console/quick-search/types";

function titleScore(title: string, query: string): number {
  const value = title.trim().toLowerCase();
  const needle = query.trim().toLowerCase();
  if (value === needle) {
    return 0;
  }
  if (value.startsWith(needle)) {
    return 1;
  }
  if (value.includes(needle)) {
    return 2;
  }
  return 3;
}

export function rankConsoleHits(
  hits: readonly ConsoleSearchHit[],
  query: string,
  employerId: number | null,
): ConsoleSearchHit[] {
  const grouped = new Map<string, ConsoleSearchHit[]>();
  for (const hit of hits) {
    if (hit.href.trim() === "") {
      continue;
    }
    const list = grouped.get(hit.group) ?? [];
    list.push(hit);
    grouped.set(hit.group, list);
  }

  const ranked: ConsoleSearchHit[] = [];
  for (const group of CONSOLE_SEARCH_GROUP_ORDER) {
    const list = grouped.get(group) ?? [];
    list.sort((left, right) => {
      if (employerId != null) {
        const leftCurrent = left.employerId === employerId ? 0 : 1;
        const rightCurrent = right.employerId === employerId ? 0 : 1;
        if (leftCurrent !== rightCurrent) {
          return leftCurrent - rightCurrent;
        }
      }
      return titleScore(left.title, query) - titleScore(right.title, query);
    });
    ranked.push(...list);
  }
  return ranked;
}
