import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { extractApiCatalog } from "./extract-api.ts";

const FIXTURE = `
const PROCEDURE_BY_TAB = {
  auth: "USP_UPD_TCustomerSettings_Auth",
  la: "USP_UPD_TCustomerSettings_LNA",
  meetingIntegrations: "USP_UPD_TCustomerSettings_MeetingIntegrations",
};
module.exports = async (req, res, next) => {
  const { tab, customerSettingObject, customerId } = req.body;
  const object = {
    "auth": {
      CustomerId: customerId,
      IsEmailLoginEnabled: !!customerSettingObject?.IsEmailLoginEnabled,
      AzureApplicationClientSecret: encryptSecret(customerSettingObject?.AzureApplicationClientSecret),
    },
    "la": {
      IsOpeningBalanceAdjustmentEnabled: !!customerSettingObject?.EnableOpeningBalanceAdjustment ?? false,
      WebTravel: JSON.stringify(customerSettingObject.WebTravel),
      Fixed: null,
    },
  };
  if (tab === "la") {
    object.la.Fixed = 1;
  }
};
`;

describe("extractApiCatalog", () => {
  it("maps procedure parameters to UI keys and records call transforms", () => {
    const { tabs } = extractApiCatalog(FIXTURE);
    const auth = tabs.find((tab) => tab.id === "auth");
    assert.equal(auth?.procedure, "USP_UPD_TCustomerSettings_Auth");
    assert.deepEqual(auth?.params, [
      { param: "CustomerId", uiKeys: [], transforms: [] },
      {
        param: "IsEmailLoginEnabled",
        uiKeys: ["IsEmailLoginEnabled"],
        transforms: [],
      },
      {
        param: "AzureApplicationClientSecret",
        uiKeys: ["AzureApplicationClientSecret"],
        transforms: ["encryptSecret"],
      },
    ]);
    const la = tabs.find((tab) => tab.id === "la");
    assert.deepEqual(la?.params[0]?.uiKeys, ["EnableOpeningBalanceAdjustment"]);
    assert.deepEqual(la?.params[1]?.transforms, ["JSON.stringify"]);
    assert.deepEqual(la?.params[2]?.uiKeys, []);
  });

  it("flags overridden params, tab-specific logic, and API-only tabs", () => {
    const { tabs } = extractApiCatalog(FIXTURE);
    const la = tabs.find((tab) => tab.id === "la");
    assert.deepEqual(la?.overriddenParams, ["Fixed"]);
    assert.equal(la?.hasCustomLogic, true);
    assert.equal(tabs.find((tab) => tab.id === "auth")?.hasCustomLogic, false);
    const meeting = tabs.find((tab) => tab.id === "meetingIntegrations");
    assert.deepEqual(meeting?.params, []);
    assert.equal(
      meeting?.procedure,
      "USP_UPD_TCustomerSettings_MeetingIntegrations",
    );
  });

  it("throws when the handler has no per-tab object", () => {
    assert.throws(() => extractApiCatalog("const x = 1;"), /object/);
  });
});
