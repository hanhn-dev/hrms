import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { lookupReproduceRecipe } from "./reproduce-recipes.ts";

describe("lookupReproduceRecipe", () => {
  it("prefers exact message override over feature default", () => {
    const recipe = lookupReproduceRecipe({
      message: "The Record Was Unprocessed Due To Invalid Data",
      feature: "leave",
      subjectKind: "employee",
      procedureName: null,
      functionName: null,
      path: "leave.sql",
    });
    assert.equal(recipe.feature, "my-details");
    assert.match(recipe.whyItFires, /Current Employment/i);
  });

  it("uses procedure override when message is generic", () => {
    const recipe = lookupReproduceRecipe({
      message: "Something failed",
      feature: "my-details",
      subjectKind: "employee",
      procedureName: "Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails",
      functionName: null,
      path: "x.sql",
    });
    assert.match(recipe.whyItFires, /Current Employment/i);
  });

  it("uses feature default for leave", () => {
    const recipe = lookupReproduceRecipe({
      message: "Insufficient leave balance for the period.",
      feature: "leave",
      subjectKind: "employee",
      procedureName: "SP_Leave_Apply",
      functionName: null,
      path: "SP_Leave_Apply.sql",
    });
    assert.equal(recipe.feature, "leave");
    assert.ok(recipe.hrmsSteps.some((step) => /Leave/i.test(step)));
  });

  it("falls back when feature is unknown", () => {
    const recipe = lookupReproduceRecipe({
      message: "Unexpected failure",
      feature: null,
      subjectKind: "employee",
      procedureName: null,
      functionName: "doThing",
      path: "Helpers/Misc.js",
    });
    assert.equal(recipe.feature, null);
    assert.ok(recipe.hrmsSteps.some((step) => /doThing|Misc\.js/.test(step)));
  });
});
