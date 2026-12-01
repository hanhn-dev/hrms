import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseHistoryFieldsParam } from "./catalog.ts";

describe("parseHistoryFieldsParam", () => {
  it("returns an empty list for blank input", () => {
    assert.deepEqual(parseHistoryFieldsParam(undefined), []);
    assert.deepEqual(parseHistoryFieldsParam(""), []);
  });

  it("splits, trims, and dedupes field labels", () => {
    assert.deepEqual(
      parseHistoryFieldsParam("Marital Status, Wedding Date, Marital Status"),
      ["Marital Status", "Wedding Date"],
    );
  });
});
