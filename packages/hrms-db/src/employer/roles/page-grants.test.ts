import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  menuIdsIncludingParents,
  missingRoleGrantPageIds,
  requireRoleGrantMenuId,
} from "./page-grants.ts";

const parents = new Map<number, number | null>([
  [3, null],
  [13, 3],
  [25, 13],
  [11, 1],
]);

describe("menuIdsIncludingParents", () => {
  it("includes the selected page and each parent up to the root", () => {
    assert.deepEqual(menuIdsIncludingParents(25, parents), [3, 13, 25]);
  });

  it("stops at parent id 1 and does not add the root marker", () => {
    assert.deepEqual(menuIdsIncludingParents(11, parents), [11]);
  });

  it("rejects a menu id that is not on the employer menu", () => {
    assert.throws(
      () => menuIdsIncludingParents(99, parents),
      /not on this organization's menu/,
    );
  });

  it("rejects an empty selection", () => {
    assert.throws(() => requireRoleGrantMenuId(null), /Select a menu item/);
    assert.throws(() => menuIdsIncludingParents(0, parents), /Select a menu item/);
  });
});

describe("missingRoleGrantPageIds", () => {
  it("skips a page that is already granted", () => {
    assert.deepEqual(missingRoleGrantPageIds([3, 13, 25], new Set([3, 13])), [25]);
  });

  it("returns nothing when every page is already granted", () => {
    assert.deepEqual(missingRoleGrantPageIds([3, 13, 25], new Set([3, 13, 25])), []);
  });
});
