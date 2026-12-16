import {
  emptyPullRequestSearchCriteria,
  isPullRequestSearchCriteriaEmpty,
  type PullRequestDateField,
  type PullRequestSearchCriteria,
} from "@hrms/azure-devops/criteria";
import { splitWorkItemIdTags } from "@/features/azure/pull-requests/work-item-id-tags";

export const RECENT_PULL_REQUEST_SEARCH_LIMIT = 10;

const STORAGE_KEY = "backstage.azure.recentPullRequestSearches";

export type RecentPullRequestSearch = {
  readonly id: string;
  readonly savedAt: string;
  readonly criteria: PullRequestSearchCriteria;
};

export type RecentPullRequestSearchStorage = Pick<Storage, "getItem" | "setItem">;

const listeners = new Set<() => void>();

const EMPTY_RECENT_PULL_REQUEST_SEARCHES: readonly RecentPullRequestSearch[] = [];
let recentPullRequestSearchSnapshot: readonly RecentPullRequestSearch[] = EMPTY_RECENT_PULL_REQUEST_SEARCHES;

export function subscribeRecentPullRequestSearches(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRecentPullRequestSearchSnapshot(): readonly RecentPullRequestSearch[] {
  const next = readRecentPullRequestSearches();
  if (sameRecentPullRequestSearches(recentPullRequestSearchSnapshot, next)) {
    return recentPullRequestSearchSnapshot;
  }
  recentPullRequestSearchSnapshot =
    next.length === 0 ? EMPTY_RECENT_PULL_REQUEST_SEARCHES : next;
  return recentPullRequestSearchSnapshot;
}

export function readRecentPullRequestSearches(
  storage?: RecentPullRequestSearchStorage | null,
): RecentPullRequestSearch[] {
  const resolved = resolveStorage(storage);
  if (!resolved) {
    return [];
  }
  return readStore(resolved);
}

export function rememberRecentPullRequestSearch(
  criteria: PullRequestSearchCriteria,
  storage?: RecentPullRequestSearchStorage | null,
  savedAt: string = new Date().toISOString(),
): RecentPullRequestSearch[] {
  const resolved = resolveStorage(storage);
  const normalized = normalizeCriteria(criteria);
  const current = readRecentPullRequestSearches(resolved);
  if (!resolved || isPullRequestSearchCriteriaEmpty(normalized)) {
    return current;
  }

  const fingerprint = criteriaFingerprint(normalized);
  const next: RecentPullRequestSearch = {
    id: fingerprint,
    savedAt,
    criteria: normalized,
  };
  const saved = [next, ...current.filter((item) => item.id !== fingerprint)].slice(
    0,
    RECENT_PULL_REQUEST_SEARCH_LIMIT,
  );
  try {
    resolved.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    return current;
  }
  notifyListeners();
  return saved;
}

export function forgetRecentPullRequestSearch(
  id: string,
  storage?: RecentPullRequestSearchStorage | null,
): RecentPullRequestSearch[] {
  const resolved = resolveStorage(storage);
  const current = readRecentPullRequestSearches(resolved);
  if (!resolved || id.trim().length === 0) {
    return current;
  }
  const saved = current.filter((item) => item.id !== id);
  if (saved.length === current.length) {
    return current;
  }
  try {
    resolved.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    return current;
  }
  notifyListeners();
  return saved;
}

export function formatRecentPullRequestSearchLabel(criteria: PullRequestSearchCriteria): string {
  const normalized = normalizeCriteria(criteria);
  const workItemIds = splitWorkItemIdTags(normalized.workItemIds);
  const parts: string[] = [];

  if (workItemIds.length > 0) {
    const preview = workItemIds.slice(0, 2).join(", ");
    const suffix = workItemIds.length > 2 ? "…" : "";
    parts.push(
      `${workItemIds.length} work item${workItemIds.length === 1 ? "" : "s"} · ${preview}${suffix}`,
    );
  }

  if (normalized.areaPaths.length > 0) {
    parts.push(shortList("modules", normalized.areaPaths.map(lastPathSegment)));
  }
  if (normalized.types.length > 0) {
    parts.push(shortList("types", normalized.types));
  }
  if (normalized.states.length > 0) {
    parts.push(shortList("states", normalized.states));
  }
  if (normalized.iterationPaths.length > 0) {
    parts.push(shortList("sprints", normalized.iterationPaths.map(lastPathSegment)));
  }
  if (normalized.assignees.length > 0) {
    parts.push(shortList("assignees", normalized.assignees));
  }
  if (normalized.tags.length > 0) {
    parts.push(`tags ${normalized.tags}`);
  }
  if (normalized.titleContains.length > 0) {
    parts.push(`title “${normalized.titleContains}”`);
  }

  const dateLabel = formatDateLabel(normalized.dateField, normalized.dateFrom, normalized.dateTo);
  if (dateLabel !== null) {
    parts.push(dateLabel);
  }
  if (normalized.authorIds.length > 0) {
    parts.push(`${normalized.authorIds.length} author${normalized.authorIds.length === 1 ? "" : "s"}`);
  }
  if (normalized.statuses.length > 0) {
    parts.push(shortList("status", normalized.statuses));
  }

  if (parts.length === 0) {
    return "Empty search";
  }
  return parts.join(" · ");
}

export function normalizeCriteria(criteria: PullRequestSearchCriteria): PullRequestSearchCriteria {
  const empty = emptyPullRequestSearchCriteria();
  return {
    workItemIds: joinSortedIds(criteria.workItemIds),
    areaPaths: normalizeList(criteria.areaPaths),
    types: normalizeList(criteria.types),
    states: normalizeList(criteria.states),
    iterationPaths: normalizeList(criteria.iterationPaths),
    assignees: normalizeList(criteria.assignees),
    tags: criteria.tags.trim(),
    titleContains: criteria.titleContains.trim(),
    dateField: criteria.dateField === "opened" ? "opened" : empty.dateField,
    dateFrom: normalizeDate(criteria.dateFrom),
    dateTo: normalizeDate(criteria.dateTo),
    authorIds: normalizeList(criteria.authorIds),
    statuses: normalizeList(criteria.statuses),
  };
}

function criteriaFingerprint(criteria: PullRequestSearchCriteria): string {
  return JSON.stringify(criteria);
}

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function resolveStorage(
  storage?: RecentPullRequestSearchStorage | null,
): RecentPullRequestSearchStorage | null {
  if (storage) {
    return storage;
  }
  if (storage === null) {
    return null;
  }
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function readStore(storage: RecentPullRequestSearchStorage): RecentPullRequestSearch[] {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null || raw.trim().length === 0) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const entries = parsed
      .map(readEntry)
      .filter((entry): entry is RecentPullRequestSearch => entry !== null);
    const seen = new Set<string>();
    const unique: RecentPullRequestSearch[] = [];
    for (const entry of entries) {
      if (seen.has(entry.id)) {
        continue;
      }
      seen.add(entry.id);
      unique.push(entry);
      if (unique.length >= RECENT_PULL_REQUEST_SEARCH_LIMIT) {
        break;
      }
    }
    return unique;
  } catch {
    return [];
  }
}

function readEntry(value: unknown): RecentPullRequestSearch | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const entry = value as Record<string, unknown>;
  if (typeof entry.savedAt !== "string" || entry.savedAt.trim().length === 0) {
    return null;
  }
  const criteria = readCriteria(entry.criteria);
  if (criteria === null || isPullRequestSearchCriteriaEmpty(criteria)) {
    return null;
  }
  const fingerprint = criteriaFingerprint(criteria);
  const id = typeof entry.id === "string" && entry.id.trim().length > 0 ? entry.id : fingerprint;
  return {
    id,
    savedAt: entry.savedAt,
    criteria,
  };
}

function readCriteria(value: unknown): PullRequestSearchCriteria | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const raw = value as Record<string, unknown>;
  if (typeof raw.workItemIds !== "string") {
    return null;
  }
  if (
    !isStringArray(raw.areaPaths) ||
    !isStringArray(raw.types) ||
    !isStringArray(raw.states) ||
    !isStringArray(raw.iterationPaths) ||
    !isStringArray(raw.assignees) ||
    !isStringArray(raw.authorIds) ||
    !isStringArray(raw.statuses)
  ) {
    return null;
  }
  if (typeof raw.tags !== "string" || typeof raw.titleContains !== "string") {
    return null;
  }
  const dateField = readDateField(raw.dateField);
  if (dateField === null) {
    return null;
  }
  const dateFrom = readOptionalDate(raw.dateFrom);
  const dateTo = readOptionalDate(raw.dateTo);
  if (dateFrom === undefined || dateTo === undefined) {
    return null;
  }
  return normalizeCriteria({
    workItemIds: raw.workItemIds,
    areaPaths: raw.areaPaths,
    types: raw.types,
    states: raw.states,
    iterationPaths: raw.iterationPaths,
    assignees: raw.assignees,
    tags: raw.tags,
    titleContains: raw.titleContains,
    dateField,
    dateFrom,
    dateTo,
    authorIds: raw.authorIds,
    statuses: raw.statuses,
  });
}

function readDateField(value: unknown): PullRequestDateField | null {
  return value === "opened" || value === "merged" ? value : null;
}

function readOptionalDate(value: unknown): string | null | undefined {
  if (value === null) {
    return null;
  }
  if (typeof value !== "string") {
    return undefined;
  }
  return normalizeDate(value);
}

function normalizeDate(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const day = value.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

function normalizeList(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const next: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    next.push(trimmed);
  }
  return next.sort((left, right) => left.localeCompare(right));
}

function joinSortedIds(rawIds: string): string {
  return normalizeList(splitWorkItemIdTags(rawIds)).join(", ");
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function shortList(label: string, values: readonly string[]): string {
  const preview = values.slice(0, 2).join(", ");
  const suffix = values.length > 2 ? "…" : "";
  return `${label} ${preview}${suffix}`;
}

function lastPathSegment(path: string): string {
  const parts = path.split("\\");
  return parts[parts.length - 1] || path;
}

function formatDateLabel(
  dateField: PullRequestDateField,
  dateFrom: string | null,
  dateTo: string | null,
): string | null {
  if (dateFrom === null && dateTo === null) {
    return dateField === "opened" ? "Opened" : null;
  }
  const range =
    dateFrom !== null && dateTo !== null
      ? `${dateFrom}→${dateTo}`
      : dateFrom !== null
        ? `from ${dateFrom}`
        : `to ${dateTo}`;
  return `${dateField === "opened" ? "Opened" : "Merged"} ${range}`;
}

function sameRecentPullRequestSearches(
  left: readonly RecentPullRequestSearch[],
  right: readonly RecentPullRequestSearch[],
): boolean {
  return (
    left.length === right.length &&
    left.every((item, index) => {
      const other = right[index];
      return other !== undefined && item.id === other.id && item.savedAt === other.savedAt;
    })
  );
}
