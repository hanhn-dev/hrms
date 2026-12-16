import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  emptyPullRequestSearchCriteria,
  type PullRequestSearchCriteria,
} from "@hrms/azure-devops/criteria";
import {
  forgetRecentPullRequestSearch,
  formatRecentPullRequestSearchLabel,
  readRecentPullRequestSearches,
  rememberRecentPullRequestSearch,
  RECENT_PULL_REQUEST_SEARCH_LIMIT,
  type RecentPullRequestSearchStorage,
} from "./recent-pull-request-searches.ts";

describe("recent pull request searches", () => {
  it("keeps the newest search first and caps the list", () => {
    const storage = memoryStorage();
    for (let index = 0; index < RECENT_PULL_REQUEST_SEARCH_LIMIT + 1; index += 1) {
      rememberRecentPullRequestSearch(
        criteriaWithIds(`${10_000 + index}`),
        storage,
        `2026-03-${String(index + 1).padStart(2, "0")}T00:00:00.000Z`,
      );
    }

    const recent = readRecentPullRequestSearches(storage);
    assert.equal(recent.length, RECENT_PULL_REQUEST_SEARCH_LIMIT);
    assert.equal(recent[0]?.criteria.workItemIds, "10010");
    assert.equal(
      recent.some((item) => item.criteria.workItemIds === "10000"),
      false,
    );
  });

  it("dedupes equivalent criteria and moves the match to the front", () => {
    const storage = memoryStorage();
    rememberRecentPullRequestSearch(criteriaWithIds("111, 222"), storage, "2026-03-01T00:00:00.000Z");
    rememberRecentPullRequestSearch(criteriaWithIds("333"), storage, "2026-03-02T00:00:00.000Z");
    rememberRecentPullRequestSearch(criteriaWithIds(" 222 , 111 "), storage, "2026-03-03T00:00:00.000Z");

    const recent = readRecentPullRequestSearches(storage);
    assert.equal(recent.length, 2);
    assert.equal(recent[0]?.criteria.workItemIds, "111, 222");
    assert.equal(recent[0]?.savedAt, "2026-03-03T00:00:00.000Z");
    assert.equal(recent[1]?.criteria.workItemIds, "333");
  });

  it("ignores empty criteria and bad stored JSON", () => {
    const storage = memoryStorage();
    const emptyResult = rememberRecentPullRequestSearch(emptyPullRequestSearchCriteria(), storage);
    assert.deepEqual(emptyResult, []);

    storage.setItem("backstage.azure.recentPullRequestSearches", "{");
    assert.deepEqual(readRecentPullRequestSearches(storage), []);
  });

  it("returns the previous list when storage cannot be written", () => {
    const storage = memoryStorage();
    rememberRecentPullRequestSearch(criteriaWithIds("111"), storage);
    const blocked: RecentPullRequestSearchStorage = {
      getItem: (key) => storage.getItem(key),
      setItem: () => {
        throw new Error("full");
      },
    };
    const result = rememberRecentPullRequestSearch(criteriaWithIds("222"), blocked);
    assert.deepEqual(
      result.map((item) => item.criteria.workItemIds),
      ["111"],
    );
  });

  it("forgets one entry by id", () => {
    const storage = memoryStorage();
    rememberRecentPullRequestSearch(criteriaWithIds("111"), storage);
    rememberRecentPullRequestSearch(criteriaWithIds("222"), storage);
    const [first] = readRecentPullRequestSearches(storage);
    assert.ok(first);
    const remaining = forgetRecentPullRequestSearch(first.id, storage);
    assert.deepEqual(
      remaining.map((item) => item.criteria.workItemIds),
      ["111"],
    );
  });

  it("returns an empty list when storage is unavailable", () => {
    assert.deepEqual(readRecentPullRequestSearches(null), []);
    assert.deepEqual(rememberRecentPullRequestSearch(criteriaWithIds("111"), null), []);
  });

  it("formats labels with work items first", () => {
    assert.equal(
      formatRecentPullRequestSearchLabel(criteriaWithIds("12345, 45678, 8910")),
      "3 work items · 12345, 45678…",
    );
    assert.equal(
      formatRecentPullRequestSearchLabel({
        ...emptyPullRequestSearchCriteria(),
        dateField: "merged",
        dateFrom: "2026-03-01",
        dateTo: "2026-03-15",
        authorIds: ["a", "b"],
      }),
      "Merged 2026-03-01→2026-03-15 · 2 authors",
    );
  });
});

function criteriaWithIds(workItemIds: string): PullRequestSearchCriteria {
  return {
    ...emptyPullRequestSearchCriteria(),
    workItemIds,
  };
}

function memoryStorage(): RecentPullRequestSearchStorage & {
  setItem: (key: string, value: string) => void;
} {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}
