import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { isReproFeatureId, parseGraylogPaste } from "./parse-paste.ts";

describe("parseGraylogPaste", () => {
  it("returns needsOverride when paste is empty", () => {
    const parsed = parseGraylogPaste("   ");
    assert.equal(parsed.employerId, null);
    assert.deepEqual(parsed.needsOverride, ["paste"]);
    assert.deepEqual(parsed.featureHints, []);
  });

  it("extracts employer, employee, procedure, and leave hint", () => {
    const parsed = parseGraylogPaste(`
Error: SqlException in SP_GetLeaveBalance
ParamterValue: EmployerID= 42 EmployeeID= 1001 LeaveType=AL
Message: Negative leave balance for employment
`);
    assert.equal(parsed.employerId, 42);
    assert.equal(parsed.employeeId, 1001);
    assert.equal(parsed.procedureName, "SP_GetLeaveBalance");
    assert.ok(parsed.featureHints.includes("leave"));
    assert.ok(parsed.rawSnippets.length > 0);
  });

  it("extracts EmploymentNumber and login feature", () => {
    const parsed = parseGraylogPaste(
      "User= EMP-00901 locked out InvalidLoginAttemptCount=5 System.Exception",
    );
    assert.equal(parsed.employmentNumber, "EMP-00901");
    assert.ok(parsed.featureHints.includes("login"));
    assert.equal(parsed.exceptionType, "System.Exception");
  });

  it("ignores User=test as employment number", () => {
    const parsed = parseGraylogPaste("UserName= test EmployerID= 7");
    assert.equal(parsed.employmentNumber, null);
    assert.equal(parsed.employerId, 7);
    assert.ok(parsed.needsOverride.includes("employmentNumber"));
  });

  it("does not invent employer when missing", () => {
    const parsed = parseGraylogPaste("SP_UpdateWorkflow failed for EmployeeID= 3");
    assert.equal(parsed.employerId, null);
    assert.ok(parsed.needsOverride.includes("employerId"));
    assert.ok(parsed.featureHints.includes("workflows"));
  });
});

describe("isReproFeatureId", () => {
  it("accepts known features and rejects all", () => {
    assert.equal(isReproFeatureId("leave"), true);
    assert.equal(isReproFeatureId("all"), false);
    assert.equal(isReproFeatureId("nope"), false);
  });
});
