import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  RECENT_ERROR_SEARCH_LIMIT,
  forgetRecentErrorSearch,
  formatRecentErrorSearchLabel,
  readRecentErrorSearches,
  rememberRecentErrorSearch,
} from "./recent-error-searches.ts";

function memoryStorage(seed: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(seed));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key() {
      return null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe("recent error searches", () => {
  it("remembers newest first and caps the list", () => {
    const storage = memoryStorage();
    for (let i = 0; i < RECENT_ERROR_SEARCH_LIMIT + 2; i += 1) {
      rememberRecentErrorSearch(
        {
          query: `Error message number ${i} is long enough`,
          exactMatch: false,
          employmentNumber: null,
        },
        storage,
        `2026-03-01T00:00:0${i}.000Z`,
      );
    }
    const recent = readRecentErrorSearches(storage);
    assert.equal(recent.length, RECENT_ERROR_SEARCH_LIMIT);
    assert.match(recent[0]?.criteria.query ?? "", /number 11/);
  });

  it("dedupes by query + exact + employee and moves to front", () => {
    const storage = memoryStorage();
    rememberRecentErrorSearch(
      { query: "Employee ID is required.", exactMatch: false, employmentNumber: null },
      storage,
      "2026-03-01T00:00:00.000Z",
    );
    rememberRecentErrorSearch(
      { query: "Other error message here.", exactMatch: true, employmentNumber: "E1" },
      storage,
      "2026-03-02T00:00:00.000Z",
    );
    rememberRecentErrorSearch(
      { query: "Employee ID is required.", exactMatch: false, employmentNumber: null },
      storage,
      "2026-03-03T00:00:00.000Z",
    );
    const recent = readRecentErrorSearches(storage);
    assert.equal(recent.length, 2);
    assert.equal(recent[0]?.criteria.query, "Employee ID is required.");
    assert.equal(recent[0]?.savedAt, "2026-03-03T00:00:00.000Z");
  });

  it("forgets by id", () => {
    const storage = memoryStorage();
    const saved = rememberRecentErrorSearch(
      { query: "Employee ID is required.", exactMatch: true, employmentNumber: null },
      storage,
    );
    const id = saved[0]?.id;
    assert.ok(id);
    forgetRecentErrorSearch(id, storage);
    assert.equal(readRecentErrorSearches(storage).length, 0);
  });

  it("formats labels with exact and employment hints", () => {
    assert.equal(
      formatRecentErrorSearchLabel({
        query: "Employee ID is required.",
        exactMatch: true,
        employmentNumber: "E100",
      }),
      "Employee ID is required. · exact · emp E100",
    );
  });
});
