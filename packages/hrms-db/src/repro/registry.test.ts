import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { listReproPacks, selectReproPacks } from "./registry.ts";

describe("selectReproPacks", () => {
  it("returns every pack when features are empty", () => {
    const packs = selectReproPacks([]);
    assert.equal(packs.length, listReproPacks().length);
    assert.equal(packs[0]?.feature, "identity");
  });

  it("auto-includes identity when another pack is selected", () => {
    const packs = selectReproPacks(["leave"]);
    assert.deepEqual(
      packs.map((pack) => pack.feature),
      ["identity", "leave"],
    );
  });

  it("keeps identity alone when only identity is selected", () => {
    const packs = selectReproPacks(["identity"]);
    assert.deepEqual(
      packs.map((pack) => pack.feature),
      ["identity"],
    );
  });
});
