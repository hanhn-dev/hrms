import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { buildCatalogEntry, extractMessageCandidates } from "./extract-messages.ts";

describe("extractMessageCandidates", () => {
  it("finds JS message literals", () => {
    const text = 'return { isSuccess: false, message: "Employee ID is required." };\n';
    const hits = extractMessageCandidates("Handlers/Update.js", text);
    assert.equal(hits.length, 1);
    assert.equal(hits[0]?.message, "Employee ID is required.");
    assert.equal(hits[0]?.line, 1);
  });

  it("indexes new Error / throw strings that contain apostrophes", () => {
    const text = [
      'myDetailsLogger.warned(new Error("Couldn\'t process the update."), {',
      "  action: \"updateSection\",",
      "});",
      'throw new Error("[MyDetails] Couldn\'t process the update.");',
    ].join("\n");
    const hits = extractMessageCandidates(
      "Features/Employee/MyDetails/Utils/ProcessMyDetailsUpdate.js",
      text,
    );
    assert.ok(hits.some((hit) => hit.message === "Couldn't process the update."));
    assert.ok(hits.some((hit) => hit.message === "[MyDetails] Couldn't process the update."));
  });

  it("finds SQL ErrorMessage assignments", () => {
    const text = "SET @ErrorMessage = N'Goal Period Name already Exists.'\n";
    const hits = extractMessageCandidates("SP_PMS_Save.sql", text);
    assert.equal(hits.length, 1);
    assert.equal(hits[0]?.message, "Goal Period Name already Exists.");
  });

  it("indexes My Details @UnProcessedIDs user messages", () => {
    const text = [
      "If @ErrorMessage IS NOT NULL",
      "BEGIN",
      "  SET @UnProcessedIDs='The Record Was Unprocessed Due To Invalid Data'",
      "END",
    ].join("\n");
    const hits = extractMessageCandidates(
      "HRMS/STOREPROCEDURE/Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails.sql",
      text,
    );
    assert.ok(
      hits.some((hit) => hit.message === "The Record Was Unprocessed Due To Invalid Data"),
    );
  });

  it("skips short or non-letter strings", () => {
    const text = 'message: "short";\nmessage: "123456789012";\n';
    const hits = extractMessageCandidates("a.js", text);
    assert.equal(hits.length, 0);
  });
});

describe("buildCatalogEntry", () => {
  it("fills layer, condition, and feature hint", () => {
    const text = [
      "IF @Name IS NULL",
      "BEGIN",
      "  SET @ErrorMessage = N'Goal Period Name already Exists.'",
      "END",
    ].join("\n");
    const entry = buildCatalogEntry({
      relativePath: "HRMS/STOREPROCEDURE/SP_PMS_SaveGoal.sql",
      text,
      message: "Goal Period Name already Exists.",
      line: 3,
      sourceRoot: "db",
    });
    assert.equal(entry.layer, "database");
    assert.equal(entry.procedureName, "SP_PMS_SaveGoal");
    assert.equal(entry.functionName, "SP_PMS_SaveGoal");
    assert.ok(entry.conditionExcerpt.includes("IF @Name IS NULL"));
    assert.ok(entry.conditionSummary.length > 0);
  });

  it("captures JS enclosing function name", () => {
    const text = [
      "async function processSection(input) {",
      "  if (!input.employeeId) {",
      '    return { message: "Employee ID is required." };',
      "  }",
      "}",
    ].join("\n");
    const entry = buildCatalogEntry({
      relativePath: "Features/Employee/Handlers/Update.js",
      text,
      message: "Employee ID is required.",
      line: 3,
      sourceRoot: "source",
    });
    assert.equal(entry.functionName, "processSection");
    assert.match(entry.conditionExcerpt, /if \(!input\.employeeId\)/);
  });
});
