import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { HrmsDb } from "../../shared/client.ts";
import { emptyConsoleSearch, searchConsoleRecords } from "./index.ts";

function unusedDb(): HrmsDb {
  return {
    $queryRaw: async () => {
      throw new Error("short queries must not reach the database");
    },
  } as unknown as HrmsDb;
}

describe("searchConsoleRecords", () => {
  it("returns empty lists for a short or blank query", async () => {
    const empty = emptyConsoleSearch();
    assert.deepEqual(await searchConsoleRecords(unusedDb(), ""), empty);
    assert.deepEqual(await searchConsoleRecords(unusedDb(), "a"), empty);
    assert.deepEqual(await searchConsoleRecords(unusedDb(), "  "), empty);
  });
});
