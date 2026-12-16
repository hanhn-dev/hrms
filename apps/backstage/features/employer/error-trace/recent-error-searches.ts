export const RECENT_ERROR_SEARCH_LIMIT = 10;

const STORAGE_KEY = "backstage.employer.recentErrorTraceSearches";

export type RecentErrorSearchCriteria = {
  readonly query: string;
  readonly exactMatch: boolean;
  readonly employmentNumber: string | null;
};

export type RecentErrorSearch = {
  readonly id: string;
  readonly savedAt: string;
  readonly criteria: RecentErrorSearchCriteria;
};

export type RecentErrorSearchStorage = Pick<Storage, "getItem" | "setItem">;

const listeners = new Set<() => void>();

export const EMPTY_RECENT_ERROR_SEARCHES: readonly RecentErrorSearch[] = [];
let snapshot: readonly RecentErrorSearch[] = EMPTY_RECENT_ERROR_SEARCHES;

export function subscribeRecentErrorSearches(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRecentErrorSearchSnapshot(): readonly RecentErrorSearch[] {
  const next = readRecentErrorSearches();
  if (sameRecentErrorSearches(snapshot, next)) {
    return snapshot;
  }
  snapshot = next.length === 0 ? EMPTY_RECENT_ERROR_SEARCHES : next;
  return snapshot;
}

export function readRecentErrorSearches(
  storage?: RecentErrorSearchStorage | null,
): RecentErrorSearch[] {
  const resolved = resolveStorage(storage);
  if (!resolved) {
    return [];
  }
  return readStore(resolved);
}

export function rememberRecentErrorSearch(
  criteria: RecentErrorSearchCriteria,
  storage?: RecentErrorSearchStorage | null,
  savedAt: string = new Date().toISOString(),
): RecentErrorSearch[] {
  const resolved = resolveStorage(storage);
  const normalized = normalizeCriteria(criteria);
  const current = readRecentErrorSearches(resolved);
  if (!resolved || normalized.query.length < 2) {
    return current;
  }

  const fingerprint = criteriaFingerprint(normalized);
  const next: RecentErrorSearch = {
    id: fingerprint,
    savedAt,
    criteria: normalized,
  };
  const saved = [next, ...current.filter((item) => item.id !== fingerprint)].slice(
    0,
    RECENT_ERROR_SEARCH_LIMIT,
  );
  try {
    resolved.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    return current;
  }
  notifyListeners();
  return saved;
}

export function forgetRecentErrorSearch(
  id: string,
  storage?: RecentErrorSearchStorage | null,
): RecentErrorSearch[] {
  const resolved = resolveStorage(storage);
  const current = readRecentErrorSearches(resolved);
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

export function formatRecentErrorSearchLabel(criteria: RecentErrorSearchCriteria): string {
  const normalized = normalizeCriteria(criteria);
  const message =
    normalized.query.length > 72
      ? `${normalized.query.slice(0, 71)}…`
      : normalized.query;
  const parts = [message];
  if (normalized.exactMatch) {
    parts.push("exact");
  }
  if (normalized.employmentNumber) {
    parts.push(`emp ${normalized.employmentNumber}`);
  }
  return parts.join(" · ");
}

export function normalizeCriteria(
  criteria: RecentErrorSearchCriteria,
): RecentErrorSearchCriteria {
  const employment = criteria.employmentNumber?.trim() || null;
  return {
    query: criteria.query.trim().replace(/\s+/g, " "),
    exactMatch: Boolean(criteria.exactMatch),
    employmentNumber: employment && employment.length > 0 ? employment : null,
  };
}

function criteriaFingerprint(criteria: RecentErrorSearchCriteria): string {
  return JSON.stringify({
    query: criteria.query.toLowerCase(),
    exactMatch: criteria.exactMatch,
    employmentNumber: criteria.employmentNumber,
  });
}

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function resolveStorage(
  storage?: RecentErrorSearchStorage | null,
): RecentErrorSearchStorage | null {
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

function readStore(storage: RecentErrorSearchStorage): RecentErrorSearch[] {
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
      .filter((entry): entry is RecentErrorSearch => entry !== null);
    const seen = new Set<string>();
    const unique: RecentErrorSearch[] = [];
    for (const entry of entries) {
      if (seen.has(entry.id)) {
        continue;
      }
      seen.add(entry.id);
      unique.push(entry);
      if (unique.length >= RECENT_ERROR_SEARCH_LIMIT) {
        break;
      }
    }
    return unique;
  } catch {
    return [];
  }
}

function readEntry(value: unknown): RecentErrorSearch | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const entry = value as Record<string, unknown>;
  if (typeof entry.savedAt !== "string" || entry.savedAt.trim().length === 0) {
    return null;
  }
  const criteria = readCriteria(entry.criteria);
  if (criteria === null || criteria.query.length < 2) {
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

function readCriteria(value: unknown): RecentErrorSearchCriteria | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const raw = value as Record<string, unknown>;
  if (typeof raw.query !== "string") {
    return null;
  }
  if (typeof raw.exactMatch !== "boolean") {
    return null;
  }
  let employmentNumber: string | null = null;
  if (raw.employmentNumber === null || raw.employmentNumber === undefined) {
    employmentNumber = null;
  } else if (typeof raw.employmentNumber === "string") {
    employmentNumber = raw.employmentNumber;
  } else {
    return null;
  }
  return normalizeCriteria({
    query: raw.query,
    exactMatch: raw.exactMatch,
    employmentNumber,
  });
}

function sameRecentErrorSearches(
  left: readonly RecentErrorSearch[],
  right: readonly RecentErrorSearch[],
): boolean {
  return (
    left.length === right.length &&
    left.every((item, index) => {
      const other = right[index];
      return other !== undefined && item.id === other.id && item.savedAt === other.savedAt;
    })
  );
}
