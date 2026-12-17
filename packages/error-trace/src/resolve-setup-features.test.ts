import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { resolveSetupFeatures } from "./resolve-setup-features.ts";

describe("resolveSetupFeatures", () => {
  it("routes leave hits to identity + leave", () => {
    const routed = resolveSetupFeatures({
      featureHint: "leave",
      path: "STOREPROCEDURE/SP_Leave_Apply.sql",
      message: "Insufficient leave balance.",
      procedureName: "SP_Leave_Apply",
      functionName: null,
    });
    assert.equal(routed.primaryFeature, "leave");
    assert.deepEqual(routed.features, ["identity", "leave"]);
    assert.equal(routed.subjectKind, "employee");
    assert.match(routed.willApplyLabel, /Identity/i);
    assert.match(routed.willApplyLabel, /Leave/i);
  });

  it("routes settings hits to settings only (employer-scoped)", () => {
    const routed = resolveSetupFeatures({
      featureHint: "settings",
      path: "STOREPROCEDURE/SP_GetCustomerSettings.sql",
      message: "Settings not configured.",
      procedureName: null,
      functionName: null,
    });
    assert.equal(routed.primaryFeature, "settings");
    assert.deepEqual(routed.features, ["settings"]);
    assert.equal(routed.subjectKind, "employer");
  });

  it("adds identity to settings when employment number is supplied", () => {
    const routed = resolveSetupFeatures({
      featureHint: "settings",
      path: "a.sql",
      message: "x",
      procedureName: null,
      functionName: null,
      employmentNumber: "E100",
    });
    assert.deepEqual(routed.features, ["identity", "settings"]);
    assert.equal(routed.subjectKind, "employee");
  });

  it("falls back to identity when feature is unknown", () => {
    const routed = resolveSetupFeatures({
      featureHint: null,
      path: "Helpers/Misc.js",
      message: "Something went wrong.",
      procedureName: null,
      functionName: null,
    });
    assert.equal(routed.primaryFeature, null);
    assert.deepEqual(routed.features, ["identity"]);
    assert.equal(routed.subjectKind, "employee");
  });

  it("derives my-details from path when hint is missing", () => {
    const routed = resolveSetupFeatures({
      featureHint: null,
      path: "HRMS/STOREPROCEDURE/Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails.sql",
      message: "The Record Was Unprocessed Due To Invalid Data",
      procedureName: "Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails",
      functionName: null,
    });
    assert.equal(routed.primaryFeature, "my-details");
    assert.deepEqual(routed.features, ["identity", "my-details"]);
  });
});
