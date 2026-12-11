import { Prisma } from "../../generated/prisma/client";
import { likeContains } from "../../shared/page.ts";

const FUZZY_MIN_LENGTH = 3;
const FUZZY_MAX_LENGTH = 40;
const FUZZY_PATTERN_LIMIT = 36;
const FUZZY_DELETE_MIN_LENGTH = 4;

function escapeLikeLiteral(value: string): string {
  return value.replace(/[[%_\]]/g, "[$&]");
}

function hasLetter(value: string): boolean {
  return /[A-Za-z]/.test(value);
}

/**
 * LIKE patterns that catch one-character typos, transpositions, and a missing
 * or extra character. Digit-only queries stay exact so employment numbers do
 * not expand into nearby values.
 */
export function fuzzyLikePatterns(query: string): string[] {
  const q = query.trim();
  if (q.length < FUZZY_MIN_LENGTH || q.length > FUZZY_MAX_LENGTH || !hasLetter(q)) {
    return [];
  }

  const chars = [...q];
  const escaped = chars.map(escapeLikeLiteral);
  const patterns: string[] = [];
  const seen = new Set<string>();

  const add = (pattern: string): void => {
    if (patterns.length >= FUZZY_PATTERN_LIMIT || seen.has(pattern)) {
      return;
    }
    seen.add(pattern);
    patterns.push(pattern);
  };

  for (let index = 0; index < chars.length - 1; index += 1) {
    if (chars[index] === chars[index + 1]) {
      continue;
    }
    const swapped = chars.slice();
    const current = swapped[index];
    const next = swapped[index + 1];
    if (current == null || next == null) {
      continue;
    }
    swapped[index] = next;
    swapped[index + 1] = current;
    add(likeContains(swapped.join("")));
  }

  for (let index = 0; index < escaped.length; index += 1) {
    const parts = escaped.slice();
    parts[index] = "_";
    add(`%${parts.join("")}%`);
  }

  if (q.length >= FUZZY_DELETE_MIN_LENGTH) {
    for (let index = 0; index < chars.length; index += 1) {
      const shortened = chars.filter((_, current) => current !== index).join("");
      if (shortened.length >= 4) {
        add(likeContains(shortened));
      }
    }
  }

  for (let index = 0; index <= escaped.length; index += 1) {
    add(`%${[...escaped.slice(0, index), "_", ...escaped.slice(index)].join("")}%`);
  }

  return patterns;
}

function likeAny(column: Prisma.Sql, patterns: readonly string[]): Prisma.Sql[] {
  return patterns.map((pattern) => Prisma.sql`${column} LIKE ${pattern}`);
}

function likeClause(parts: Prisma.Sql[]): Prisma.Sql {
  if (parts.length === 0) {
    return Prisma.sql`1 = 0`;
  }
  return Prisma.sql`(${Prisma.join(parts, " OR ")})`;
}

/** Substring match used for the first, cheaper lookup. */
export function containsMatch(columns: readonly Prisma.Sql[], query: string): Prisma.Sql {
  const contains = likeContains(query);
  const parts: Prisma.Sql[] = [];
  for (const column of columns) {
    parts.push(...likeAny(column, [contains]));
  }
  return likeClause(parts);
}

/** Typo patterns only. Used when substring matches are scarce. */
export function fuzzyMatch(columns: readonly Prisma.Sql[], query: string): Prisma.Sql {
  const fuzzy = fuzzyLikePatterns(query);
  const parts: Prisma.Sql[] = [];
  for (const column of columns) {
    parts.push(...likeAny(column, fuzzy));
  }
  return likeClause(parts);
}

function editDistance(left: string, right: string): number {
  const rows = left.length + 1;
  const cols = right.length + 1;
  const grid: number[][] = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) {
    grid[i]![0] = i;
  }
  for (let j = 0; j < cols; j += 1) {
    grid[0]![j] = j;
  }
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      let value = Math.min(grid[i - 1]![j]! + 1, grid[i]![j - 1]! + 1, grid[i - 1]![j - 1]! + cost);
      if (
        i > 1 &&
        j > 1 &&
        left[i - 1] === right[j - 2] &&
        left[i - 2] === right[j - 1]
      ) {
        value = Math.min(value, grid[i - 2]![j - 2]! + 1);
      }
      grid[i]![j] = value;
    }
  }
  return grid[left.length]![right.length]!;
}

/** Smallest edit distance between the query and a word or nearby substring. */
export function fuzzyDistance(query: string, text: string): number {
  const needle = query.trim().toLowerCase();
  const value = text.trim().toLowerCase();
  if (needle === "" || value === "") {
    return 99;
  }
  if (value.includes(needle)) {
    return 0;
  }
  let best = 99;
  for (const word of value.split(/[^a-z0-9]+/).filter(Boolean)) {
    best = Math.min(best, editDistance(needle, word));
  }
  const minLen = Math.max(1, needle.length - 2);
  const maxLen = Math.min(value.length, needle.length + 2);
  for (let len = minLen; len <= maxLen; len += 1) {
    for (let index = 0; index + len <= value.length; index += 1) {
      best = Math.min(best, editDistance(needle, value.slice(index, index + len)));
      if (best === 0) {
        return 0;
      }
    }
  }
  return best;
}

function closeEnough(query: string, text: string): boolean {
  const needle = query.trim().toLowerCase();
  const limit = fuzzyScoreLimit(needle);
  const first = needle[0] ?? "";
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  for (const word of words) {
    if (
      editDistance(needle, word) <= limit &&
      (word.startsWith(first) || Math.abs(word.length - needle.length) === 0)
    ) {
      return true;
    }
    for (let start = 1; start < word.length; start += 1) {
      const part = word.slice(start);
      if (Math.abs(part.length - needle.length) > 1) {
        continue;
      }
      if (part.startsWith(first) && editDistance(needle, part) <= limit) {
        return true;
      }
    }
  }
  return false;
}

function closestLengthGap(query: string, text: string): number {
  const needle = query.trim().toLowerCase();
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  let bestScore = 99;
  let bestGap = 99;
  for (const word of words) {
    const score = editDistance(needle, word);
    const gap = Math.abs(word.length - needle.length);
    if (score < bestScore || (score === bestScore && gap < bestGap)) {
      bestScore = score;
      bestGap = gap;
    }
  }
  return bestGap;
}

export function fuzzyScoreLimit(query: string): number {
  return query.trim().length >= 6 ? 2 : 1;
}

export function mergeFuzzyHits<T>(
  query: string,
  exact: readonly T[],
  extra: readonly T[],
  keyOf: (row: T) => string,
  textOf: (row: T) => string,
  limit: number,
): T[] {
  const seen = new Set(exact.map(keyOf));
  const limitScore = fuzzyScoreLimit(query);
  const ranked = extra
    .filter((row) => !seen.has(keyOf(row)))
    .map((row) => ({
      row,
      score: fuzzyDistance(query, textOf(row)),
      gap: closestLengthGap(query, textOf(row)),
      close: closeEnough(query, textOf(row)),
    }))
    .filter((item) => item.score <= limitScore && item.close)
    .sort((left, right) => left.score - right.score || left.gap - right.gap)
    .map((item) => item.row);
  return [...exact, ...ranked].slice(0, limit);
}

/** Run typo matching only when substring search found fewer than three hits. */
export function needsFuzzy(query: string, exactCount: number): boolean {
  return exactCount < 3 && fuzzyLikePatterns(query).length > 0;
}

/** Keep substring hits ahead of typo-only hits inside the same result limit. */
export function containsFirst(columns: readonly Prisma.Sql[], query: string): Prisma.Sql {
  const contains = likeContains(query);
  const checks = containsColumnsChecks(columns, contains);
  if (checks.length === 0) {
    return Prisma.sql`0`;
  }
  return Prisma.sql`CASE WHEN ${Prisma.join(checks, " OR ")} THEN 0 ELSE 1 END`;
}

function containsColumnsChecks(columns: readonly Prisma.Sql[], contains: string): Prisma.Sql[] {
  return columns.map((column) => Prisma.sql`${column} LIKE ${contains}`);
}
