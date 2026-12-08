import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  notMirroredHeading,
  notMirroredLine,
  notMirroredTabsDescription,
} from "./not-mirrored.ts";

const tagSetting = {
  label: "Employee tags",
  reason: "HRMS writes an audit row on every change.",
};

describe("notMirroredHeading", () => {
  it("returns nothing when every setting is mirrored", () => {
    assert.equal(notMirroredHeading([]), null);
  });

  it("counts one setting", () => {
    assert.equal(
      notMirroredHeading([tagSetting]),
      "1 setting is managed in HRMS only",
    );
  });

  it("counts several settings", () => {
    assert.equal(
      notMirroredHeading([tagSetting, tagSetting]),
      "2 settings are managed in HRMS only",
    );
  });
});

describe("notMirroredLine", () => {
  it("joins the label and reason", () => {
    assert.equal(
      notMirroredLine(tagSetting),
      "Employee tags: HRMS writes an audit row on every change.",
    );
  });
});

describe("notMirroredTabsDescription", () => {
  it("returns nothing when every tab is mirrored", () => {
    assert.equal(notMirroredTabsDescription([]), null);
  });

  it("lists each tab with its reason", () => {
    assert.equal(
      notMirroredTabsDescription([
        { label: "Documents", reason: "custom editor" },
        { label: "Alumni", reason: "audit rows" },
      ]),
      "Edit these HRMS Customer Settings tabs in HRMS: Documents (custom editor); Alumni (audit rows).",
    );
  });
});
