import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { extractUiCatalog } from "./extract-ui.ts";

const FIXTURE = `
import ChangeBusinessUnitLabelTo from "./Custom/ChangeBusinessUnitLabelTo";
export const SETTING_KEYS = {
  auth: {
    label: "Auth Settings",
    keys: [
      "IsEmailLoginEnabled",
      // "SaralIntegration",
      "BusinessUnit",
    ],
  },
  la: {
    label: "L&A Settings",
    customComponent: "LASubTabsSetting",
    keys: ["ReportFilterOn"],
    groups: {
      genericSettings: { label: "Generic Settings", keys: ["ReportFilterOn"] },
    },
  },
};
const YesOption = { label: "Yes", value: true };
const NoOption = { label: "No", value: false };
const YesNoOptions = [YesOption, NoOption];
const Gate = { key: "IsEmailLoginEnabled", value: true };
export const SETTING_MAPPINGS = {
  IsEmailLoginEnabled: {
    label: "Email Login Enabled",
    description: \`Shows email login\`,
    type: "checkbox",
    options: YesNoOptions,
    noText: "Manual",
    yesText: "Auto",
  },
  BusinessUnit: {
    label: "Change 'Business Unit' label to", type: "custom",
    component: <ChangeBusinessUnitLabelTo />
  },
  ReportFilterOn: {
    label: "Leave Report Date Basis",
    type: "radio",
    minValue: 1,
    maxValue: -1,
    enabledWhen: Gate,
    options: [
      { label: "Effective Date", value: "T", tooltip: "x" },
      { label: "Posted Date", value: "P" },
    ],
  },
  Hidden: { skipRender: true },
  Scale: { label: "", type: "custom", component: <><br/><FeedbackRatingScale /></> },
};
`;

describe("extractUiCatalog", () => {
  it("reads tabs, groups, and skips commented-out keys", () => {
    const catalog = extractUiCatalog(FIXTURE);
    assert.deepEqual(
      catalog.tabs.map((tab) => [tab.id, tab.label, tab.keys]),
      [
        ["auth", "Auth Settings", ["IsEmailLoginEnabled", "BusinessUnit"]],
        ["la", "L&A Settings", ["ReportFilterOn"]],
      ],
    );
    assert.equal(catalog.tabs[1]?.customComponent, "LASubTabsSetting");
    assert.deepEqual(catalog.tabs[1]?.groups, [
      {
        id: "genericSettings",
        label: "Generic Settings",
        keys: ["ReportFilterOn"],
      },
    ]);
  });

  it("resolves option constants, enabledWhen, min/max, and JSX components", () => {
    const { settings } = extractUiCatalog(FIXTURE);
    assert.deepEqual(settings.IsEmailLoginEnabled?.options, [
      { label: "Yes", value: true },
      { label: "No", value: false },
    ]);
    assert.equal(
      settings.IsEmailLoginEnabled?.description,
      "Shows email login",
    );
    assert.equal(settings.IsEmailLoginEnabled?.yesText, "Auto");
    assert.equal(settings.BusinessUnit?.component, "ChangeBusinessUnitLabelTo");
    assert.equal(settings.BusinessUnit?.type, "custom");
    assert.deepEqual(settings.ReportFilterOn?.enabledWhen, {
      key: "IsEmailLoginEnabled",
      value: true,
    });
    assert.equal(settings.ReportFilterOn?.min, 1);
    assert.equal(settings.ReportFilterOn?.max, -1);
    assert.deepEqual(
      settings.ReportFilterOn?.options?.map((option) => option.value),
      ["T", "P"],
    );
    assert.equal(settings.Hidden?.skipRender, true);
    assert.equal(settings.Hidden?.label, null);
    assert.equal(settings.Scale?.component, "FeedbackRatingScale");
  });

  it("throws when the constants objects are missing", () => {
    assert.throws(
      () => extractUiCatalog("export const OTHER = {};"),
      /SETTING_KEYS/,
    );
  });
});
