import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  CUSTOMER_SETTING_CATEGORY_IDS,
  CUSTOMER_SETTING_FIELD_BY_KEY,
  CUSTOMER_SETTING_TABS_NOT_MIRRORED,
  CUSTOMER_SETTINGS_BACKSTAGE_ONLY,
  CUSTOMER_SETTINGS_NOT_MIRRORED,
  notMirroredForCategory,
} from "./catalog.ts";

describe("customer settings sync acknowledgements", () => {
  it("never lists a mirrored key as not mirrored", () => {
    const keys = new Set<string>();
    for (const item of CUSTOMER_SETTINGS_NOT_MIRRORED) {
      assert.equal(
        CUSTOMER_SETTING_FIELD_BY_KEY[item.key],
        undefined,
        `${item.key} is mirrored`,
      );
      assert.equal(keys.has(item.key), false, `duplicate ${item.key}`);
      keys.add(item.key);
      assert.ok(item.reason.trim().length > 0, `${item.key} needs a reason`);
      assert.ok(item.label.trim().length > 0, `${item.key} needs a label`);
    }
  });

  it("only lists tabs Backstage has no category for", () => {
    for (const tab of CUSTOMER_SETTING_TABS_NOT_MIRRORED) {
      assert.equal(
        (CUSTOMER_SETTING_CATEGORY_IDS as readonly string[]).includes(tab.id),
        false,
        `${tab.id} is a Backstage category`,
      );
      assert.ok(tab.reason.trim().length > 0, `${tab.id} needs a reason`);
    }
  });

  it("only lists Backstage-only keys that are in the catalog", () => {
    for (const item of CUSTOMER_SETTINGS_BACKSTAGE_ONLY) {
      assert.ok(
        CUSTOMER_SETTING_FIELD_BY_KEY[item.key],
        `${item.key} is not a catalog field`,
      );
      assert.ok(item.reason.trim().length > 0, `${item.key} needs a reason`);
    }
  });

  it("filters not-mirrored settings by category", () => {
    for (const id of CUSTOMER_SETTING_CATEGORY_IDS) {
      for (const item of notMirroredForCategory(id)) {
        assert.equal(item.category, id);
      }
    }
    const total = CUSTOMER_SETTING_CATEGORY_IDS.reduce(
      (sum, id) => sum + notMirroredForCategory(id).length,
      0,
    );
    assert.equal(total, CUSTOMER_SETTINGS_NOT_MIRRORED.length);
  });
});
