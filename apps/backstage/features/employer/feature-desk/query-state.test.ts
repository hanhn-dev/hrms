import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseFeatureDeskState, parseFeatureEmployerId } from "./query-state.ts";

describe("parseFeatureDeskState", () => {
  it("keeps a documented table and drops an unknown one", () => {
    const state = parseFeatureDeskState(
      { table: "tresignationdetails", employee: " E100 ", page: "2", q: "pending" },
      ["TResignationDetails", "TEmployee"],
    );
    assert.equal(state.table, "TResignationDetails");
    assert.equal(state.employee, "E100");
    assert.equal(state.page, 2);
    assert.equal(state.q, "pending");
  });

  it("falls back to the first table and ignores a short search", () => {
    const state = parseFeatureDeskState({ table: "NotListed", q: "a" }, [
      "TEmployee",
    ]);
    assert.equal(state.table, "TEmployee");
    assert.equal(state.q, null);
    assert.equal(parseFeatureDeskState({}, []).table, null);
  });
});

describe("parseFeatureEmployerId", () => {
  it("allows the template employer and rejects invalid ids", () => {
    assert.equal(parseFeatureEmployerId("0"), 0);
    assert.equal(parseFeatureEmployerId("12"), 12);
    assert.throws(() => parseFeatureEmployerId("nope"));
  });
});
