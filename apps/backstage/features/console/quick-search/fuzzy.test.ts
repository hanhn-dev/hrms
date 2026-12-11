import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { editDistanceAtMost, fuzzyTextMatch } from "./fuzzy.ts";

describe("fuzzyTextMatch", () => {
  it("matches a transposed or misspelled word", () => {
    assert.equal(fuzzyTextMatch("histroy", "History"), true);
    assert.equal(fuzzyTextMatch("wrkflow", "Workflows"), true);
    assert.equal(fuzzyTextMatch("leve", "Leave"), true);
  });

  it("keeps ordinary substring matches", () => {
    assert.equal(fuzzyTextMatch("flow", "Workflows"), true);
    assert.equal(fuzzyTextMatch("bank", "Bank Details"), true);
  });

  it("rejects unrelated text and very short typos", () => {
    assert.equal(fuzzyTextMatch("payroll", "History"), false);
    assert.equal(fuzzyTextMatch("hx", "History"), false);
  });
});

describe("editDistanceAtMost", () => {
  it("counts an adjacent swap as one edit", () => {
    assert.equal(editDistanceAtMost("nmae", "name", 1), true);
    assert.equal(editDistanceAtMost("nmae", "name", 0), false);
  });
});
