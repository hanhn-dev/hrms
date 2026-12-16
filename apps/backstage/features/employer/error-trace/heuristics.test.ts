import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  classifyLayer,
  extractConditionWindow,
  extractContainingFunction,
  featureHintFromPath,
  summarizeCondition,
} from "./heuristics.ts";

describe("classifyLayer", () => {
  it("tags SQL and database paths as database", () => {
    assert.equal(classifyLayer("HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Foo.sql"), "database");
    assert.equal(classifyLayer("HRMS/Stored Procedures/SP_Bar.sql"), "database");
  });

  it("tags API and UI paths", () => {
    assert.equal(
      classifyLayer("HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/Handlers/Update.js"),
      "api",
    );
    assert.equal(
      classifyLayer("HRMS.Web/HRMS.Web/HRM/MyDetails_React/src/components/Form.tsx"),
      "ui",
    );
  });
});

describe("extractConditionWindow", () => {
  it("walks up to the nearest if and includes the match line", () => {
    const text = [
      "function save() {",
      "  if (!employeeId) {",
      '    return { message: "Employee ID is required." };',
      "  }",
      "}",
    ].join("\n");
    const window = extractConditionWindow(text, 3);
    assert.equal(window.startLine, 2);
    assert.match(window.excerpt, /if \(!employeeId\)/);
    assert.match(window.excerpt, /Employee ID is required/);
  });
});

describe("summarizeCondition", () => {
  it("detects null checks and validation", () => {
    assert.match(summarizeCondition("if (value == null) { throw ... }"), /null/i);
    assert.match(summarizeCondition("if (!isValid) { message: 'Invalid field' }"), /validation/i);
  });
});

describe("featureHintFromPath", () => {
  it("maps leave and login keywords", () => {
    assert.equal(featureHintFromPath("Features/Leave/Handlers/Apply.js", "leave balance"), "leave");
    assert.equal(featureHintFromPath("login/TUsers.js", "password locked"), "login");
  });
});

describe("extractContainingFunction", () => {
  it("finds JS function and SQL procedure from path", () => {
    const js = [
      "async function saveEmployment(row) {",
      "  if (!row.id) {",
      '    throw new Error("Employment row is required.");',
      "  }",
      "}",
    ].join("\n");
    assert.equal(extractContainingFunction("Handlers/Save.js", js, 3), "saveEmployment");
    assert.equal(
      extractContainingFunction(
        "STOREPROCEDURE/Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails.sql",
        "SET @UnProcessedIDs='x'",
        1,
      ),
      "Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails",
    );
  });
});
