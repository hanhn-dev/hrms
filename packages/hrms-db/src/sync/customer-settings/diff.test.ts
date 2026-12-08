import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  CustomerSettingCategory,
  CustomerSettingField,
} from "../../employer/settings/catalog.ts";
import {
  diffCustomerSettings,
  hasUnexplainedDrift,
  mapHrmsType,
  proposedFieldSnippet,
  sameWording,
  type BackstageCustomerSettingCatalog,
  type HrmsCustomerSettingSources,
} from "./diff.ts";
import type { SpCatalog } from "./extract-sp.ts";

const featureSp: SpCatalog = {
  name: "USP_UPD_TCustomerSettings_Feature",
  params: [
    "CustomerId",
    "ShowChatModule",
    "IsNewThing",
    "Mystery",
    "IsFallback",
  ],
  assignments: [
    {
      table: "TCustomerSettings",
      column: "ShowChatModule",
      params: ["ShowChatModule"],
    },
    {
      table: "TCustomerSettings",
      column: "IsNewThing",
      params: ["IsNewThing"],
    },
    {
      table: "TCustomerSettings",
      column: "IsFallback",
      params: ["IsFallback"],
    },
  ],
  sideEffects: [
    {
      kind: "INSERT",
      target: "TAudit",
      context: null,
      params: [],
      columns: [],
    },
    {
      kind: "UPDATE",
      target: "TFields",
      context: "IF (@IsFallback=1)",
      params: ["IsFallback"],
      columns: [],
    },
  ],
};

function sources(): HrmsCustomerSettingSources {
  return {
    ui: {
      tabs: [
        {
          id: "feature",
          label: "Feature Settings",
          keys: [
            "ShowChatModule",
            "IsNewThing",
            "Mystery",
            "Heading",
            "Hidden",
            "IsFallback",
          ],
          groups: [],
        },
        {
          id: "celebrationHub",
          label: "Celebration Hub Settings",
          keys: ["IsHub"],
          groups: [],
        },
        { id: "alumni", label: "Alumni Settings", keys: [], groups: [] },
      ],
      settings: {
        ShowChatModule: {
          key: "ShowChatModule",
          label: "Show  Chat Module",
          description: "Shows the bot.",
          type: "checkbox",
          skipRender: false,
          readOnly: false,
        },
        IsNewThing: {
          key: "IsNewThing",
          label: "New Thing",
          description: "",
          type: "checkbox",
          options: [
            { label: "Manual", value: false },
            { label: "Auto", value: true },
          ],
          enabledWhen: { key: "ShowChatModule", value: true },
          skipRender: false,
          readOnly: false,
        },
        Mystery: {
          key: "Mystery",
          label: "Mystery",
          description: null,
          type: "custom",
          component: "MysterySetup",
          skipRender: false,
          readOnly: false,
        },
        Heading: {
          key: "Heading",
          label: "Heading",
          description: null,
          type: "headingText",
          skipRender: false,
          readOnly: false,
        },
        Hidden: {
          key: "Hidden",
          label: null,
          description: null,
          type: null,
          skipRender: true,
          readOnly: false,
        },
        IsHub: {
          key: "IsHub",
          label: "Hub",
          description: null,
          type: "checkbox",
          skipRender: false,
          readOnly: false,
        },
        IsFallback: {
          key: "IsFallback",
          label: "Fallback",
          description: null,
          type: "checkbox",
          skipRender: false,
          readOnly: false,
        },
      },
    },
    api: {
      tabs: [
        {
          id: "feature",
          procedure: "USP_UPD_TCustomerSettings_Feature",
          params: [
            { param: "CustomerId", uiKeys: [], transforms: [] },
            {
              param: "ShowChatModule",
              uiKeys: ["ShowChatModule"],
              transforms: [],
            },
            { param: "IsNewThing", uiKeys: ["IsNewThing"], transforms: [] },
            {
              param: "Mystery",
              uiKeys: ["Mystery"],
              transforms: ["encryptSecret"],
            },
          ],
          overriddenParams: [],
          hasCustomLogic: false,
        },
        {
          id: "meetingIntegrations",
          procedure: "USP_UPD_TCustomerSettings_MeetingIntegrations",
          params: [],
          overriddenParams: [],
          hasCustomLogic: true,
        },
      ],
    },
    procedures: { USP_UPD_TCustomerSettings_Feature: featureSp },
  };
}

const featureCategory: CustomerSettingCategory = {
  id: "feature",
  label: "Feature Settings",
  keys: ["ShowChatModule", "OldThing", "AllowPartialWorkflow"],
};

const fields: CustomerSettingField[] = [
  {
    key: "ShowChatModule",
    label: "Show Chat Module",
    table: "TCustomerSettings",
    column: "ChatModule",
    type: "bool",
    encoding: "bit",
  },
  {
    key: "OldThing",
    label: "Old",
    table: "TCustomerSettings",
    column: "OldThing",
    type: "bool",
  },
  {
    key: "AllowPartialWorkflow",
    label: "Allow Partial Workflow",
    table: "TCustomerSettings",
    column: "AllowPartialWorkflow",
    type: "bool",
  },
];

function backstage(
  overrides: Partial<BackstageCustomerSettingCatalog> = {},
): BackstageCustomerSettingCatalog {
  return {
    categories: [featureCategory],
    fields,
    notMirrored: [],
    notMirroredTabs: [{ id: "alumni" }],
    backstageOnly: [{ key: "AllowPartialWorkflow" }],
    ...overrides,
  };
}

describe("diffCustomerSettings", () => {
  it("proposes a missing setting with its column, order, and snippet", () => {
    const report = diffCustomerSettings(sources(), backstage());
    const missing = report.missing.find((item) => item.key === "IsNewThing");
    assert.equal(missing?.after, "ShowChatModule");
    assert.deepEqual(missing?.proposed, {
      key: "IsNewThing",
      label: "New Thing",
      table: "TCustomerSettings",
      column: "IsNewThing",
      type: "bool",
      trueLabel: "Auto",
      falseLabel: "Manual",
      enabledWhen: { key: "ShowChatModule", value: true },
    });
    assert.equal(
      missing?.snippet,
      'boolField("IsNewThing", "New Thing", { trueLabel: "Auto", falseLabel: "Manual", enabledWhen: { key: "ShowChatModule", value: true } }),',
    );
    assert.ok(missing?.flags.includes("procedureSideEffect:INSERT TAudit"));
    assert.equal(
      missing?.flags.some((flag) => flag.startsWith("sideEffect:")),
      false,
    );
  });

  it("flags complex, transformed, and unmapped settings without a proposal", () => {
    const report = diffCustomerSettings(sources(), backstage());
    const mystery = report.missing.find((item) => item.key === "Mystery");
    assert.equal(mystery?.proposed, null);
    for (const flag of [
      "apiTransform:encryptSecret",
      "complexType:custom",
      "component:MysterySetup",
      "column:unmapped",
    ]) {
      assert.ok(mystery?.flags.includes(flag), flag);
    }
    assert.deepEqual(report.unresolved, [
      {
        key: "Mystery",
        tab: "feature",
        detail: "parameter @Mystery is unmapped",
      },
    ]);
  });

  it("resolves a key the API never sends through a same-named procedure parameter", () => {
    const report = diffCustomerSettings(sources(), backstage());
    const fallback = report.missing.find((item) => item.key === "IsFallback");
    assert.deepEqual(fallback?.column, {
      status: "resolved",
      table: "TCustomerSettings",
      column: "IsFallback",
    });
    assert.ok(fallback?.flags.includes("noApiParam"));
    assert.ok(
      fallback?.flags.includes(
        "columnFromProcedureParam:USP_UPD_TCustomerSettings_Feature",
      ),
    );
    assert.ok(
      fallback?.flags.includes(
        "sideEffect:UPDATE TFields (IF (@IsFallback=1))",
      ),
    );
  });

  it("ignores heading and hidden keys, and reports label, description, and column changes", () => {
    const report = diffCustomerSettings(sources(), backstage());
    assert.equal(
      report.missing.some(
        (item) => item.key === "Heading" || item.key === "Hidden",
      ),
      false,
    );
    assert.deepEqual(
      report.changed.map((change) => [change.key, change.attribute]),
      [
        ["ShowChatModule", "column"],
        ["ShowChatModule", "description"],
      ],
    );
  });

  it("reports stale keys, new tabs, and side effects on mirrored settings", () => {
    const report = diffCustomerSettings(sources(), backstage());
    assert.deepEqual(report.stale, [
      {
        key: "OldThing",
        list: "catalog",
        detail: "Not in the HRMS UI constants or the save handler.",
      },
    ]);
    assert.deepEqual(
      report.newTabs.map((tab) => [tab.id, tab.keys]),
      [
        ["celebrationHub", ["IsHub"]],
        ["meetingIntegrations", []],
      ],
    );
    assert.deepEqual(report.acknowledged, {
      notMirrored: 0,
      notMirroredTabs: 1,
      backstageOnly: 1,
    });
    assert.deepEqual(report.sideEffects, [
      {
        procedure: "USP_UPD_TCustomerSettings_Feature",
        effects: ["INSERT TAudit", "UPDATE TFields (IF (@IsFallback=1))"],
        mirroredKeys: ["ShowChatModule"],
      },
    ]);
    assert.equal(hasUnexplainedDrift(report), true);
  });

  it("suppresses not-mirrored entries and flags acknowledgements HRMS no longer needs", () => {
    const report = diffCustomerSettings(
      sources(),
      backstage({
        notMirrored: [{ key: "Mystery" }, { key: "Gone" }],
        notMirroredTabs: [
          { id: "alumni" },
          { id: "celebrationHub" },
          { id: "meetingIntegrations" },
        ],
      }),
    );
    assert.equal(
      report.missing.some(
        (item) => item.key === "Mystery" || item.key === "IsHub",
      ),
      false,
    );
    assert.equal(report.newTabs.length, 0);
    assert.ok(
      report.stale.some(
        (item) => item.key === "Gone" && item.list === "notMirrored",
      ),
    );
  });

  it("is clean when Backstage matches HRMS", () => {
    const report = diffCustomerSettings(
      {
        ui: {
          tabs: [
            {
              id: "feature",
              label: "Feature Settings",
              keys: ["ShowChatModule"],
              groups: [],
            },
          ],
          settings: {},
        },
        api: { tabs: [] },
        procedures: {},
      },
      {
        categories: [
          {
            id: "feature",
            label: "Feature Settings",
            keys: ["ShowChatModule"],
          },
        ],
        fields: [fields[0] as CustomerSettingField],
        notMirrored: [],
        notMirroredTabs: [],
        backstageOnly: [],
      },
    );
    assert.equal(hasUnexplainedDrift(report), false);
  });
});

describe("mapHrmsType", () => {
  it("maps checkbox with non-boolean options to select and unknown types to complex", () => {
    assert.deepEqual(
      mapHrmsType({
        key: "OTRequestMode",
        label: "OT",
        description: null,
        type: "checkbox",
        options: [
          { label: "Cumulative", value: "C" },
          { label: "Breakdown", value: "B" },
        ],
        skipRender: false,
        readOnly: false,
      }),
      {
        kind: "simple",
        type: "select",
        options: [
          { label: "Cumulative", value: "C" },
          { label: "Breakdown", value: "B" },
        ],
      },
    );
    assert.deepEqual(
      mapHrmsType({
        key: "X",
        label: null,
        description: null,
        type: "multiSelection",
        skipRender: false,
        readOnly: false,
      }),
      { kind: "complex", type: "multiSelection" },
    );
    assert.deepEqual(mapHrmsType(undefined), { kind: "unknown" });
  });

  it("keeps a free-text field for selections whose options load at runtime", () => {
    assert.deepEqual(
      mapHrmsType({
        key: "providerName",
        label: "Provider",
        description: null,
        type: "selection",
        skipRender: false,
        readOnly: false,
      }),
      { kind: "simple", type: "text" },
    );
  });
});

describe("sameWording", () => {
  it("ignores case, spacing, and quote marks", () => {
    assert.equal(sameWording("Send to HR, L1", "Send to HR , L1"), true);
    assert.equal(
      sameWording(
        "Enable WhatsApp Notification",
        "EnableWhatsApp Notification",
      ),
      true,
    );
    assert.equal(
      sameWording("Enable Opening Balance", "Enable 'Opening Balance'"),
      true,
    );
    assert.equal(sameWording("Expense Cut-off Days", "Expense Cut-off"), false);
  });
});

describe("proposedFieldSnippet", () => {
  it("uses tneBool for T&E toggles and table constants for other satellite tables", () => {
    assert.equal(
      proposedFieldSnippet({
        key: "IsFoo",
        label: "Foo",
        table: "TTNEEmployerConfiguration",
        column: "FooEnabled",
        type: "bool",
      }),
      'tneBool("IsFoo", "FooEnabled", "Foo"),',
    );
    assert.equal(
      proposedFieldSnippet({
        key: "baseUrl",
        label: "URL",
        table: "TExternal_Payroll_Configuration",
        column: "BaseUrl",
        type: "text",
      }),
      'textField("baseUrl", "URL", { table: PAY, column: "BaseUrl" }),',
    );
  });
});
