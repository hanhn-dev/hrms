import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { searchText } from "@hrms/db/page";

describe("console search query", () => {
  it("ignores a short query the way the route does", () => {
    assert.equal(searchText("a"), null);
    assert.equal(searchText(""), null);
    assert.equal(searchText("E100"), "E100");
  });
});
