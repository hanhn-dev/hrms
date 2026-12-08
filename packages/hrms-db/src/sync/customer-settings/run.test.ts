import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { CustomerSettingsDriftReport } from "./diff.ts";
import { renderCustomerSettingsMarkdown } from "./run.ts";

function emptyReport(): CustomerSettingsDriftReport {
  return {
    target: "customer-settings",
    missing: [],
    changed: [],
    stale: [],
    newTabs: [],
    unresolved: [],
    sideEffects: [],
    acknowledged: { notMirrored: 2, notMirroredTabs: 1, backstageOnly: 0 },
  };
}

describe("renderCustomerSettingsMarkdown", () => {
  it("prints only the summary when nothing drifted", () => {
    const markdown = renderCustomerSettingsMarkdown(emptyReport());
    assert.match(markdown, /Missing 0 · Changed 0 · Stale 0 · New tabs 0/);
    assert.match(markdown, /2 not mirrored, 1 tabs not mirrored/);
    assert.equal(markdown.includes("## "), false);
  });

  it("escapes pipes and lists missing procedures", () => {
    const report = emptyReport();
    report.changed.push({
      key: "A",
      attribute: "label",
      backstage: "x | y",
      hrms: "z",
    });
    const markdown = renderCustomerSettingsMarkdown(report, ["USP_Missing"]);
    assert.match(markdown, /\| A \| label \| x \\\| y \| z \|/);
    assert.match(markdown, /Procedure scripts not found: USP_Missing/);
  });
});
