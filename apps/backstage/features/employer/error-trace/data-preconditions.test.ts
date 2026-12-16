import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { extractDataPreconditions } from "./data-preconditions.ts";

describe("extractDataPreconditions", () => {
  it("detects null request payload", () => {
    const items = extractDataPreconditions({
      message: "Invalid Data",
      conditionExcerpt: 'if (requestData == null) { response.Message = "Invalid Data"; }',
    });
    assert.ok(items.some((item) => item.kind === "request_payload"));
  });

  it("detects duplicate EXISTS guards with table names", () => {
    const items = extractDataPreconditions({
      message: "Record already exists",
      conditionExcerpt: `
        IF EXISTS (SELECT 1 FROM tAdvanceTypeDetails WHERE EmployerId = @EmployerId AND AdvanceType = @AdvanceType)
        BEGIN
          SELECT @Errormessage = 'Record already exists'
        END
      `,
      tables: ["tAdvanceTypeDetails"],
    });
    const dup = items.find((item) => item.kind === "duplicate_row");
    assert.ok(dup);
    assert.ok(dup.tables.includes("tAdvanceTypeDetails"));
    assert.ok(dup.subjects.includes("@EmployerId"));
  });

  it("detects missing-row NOT EXISTS guards", () => {
    const items = extractDataPreconditions({
      message: "Employee not found",
      conditionExcerpt: `
        IF NOT EXISTS (SELECT 1 FROM TEmployee WHERE Employerid = @EmployerId AND EmploymentNumber = @EmploymentNumber)
        BEGIN
          SET @ErrorMessage = N'Employee not found'
        END
      `,
    });
    assert.ok(items.some((item) => item.kind === "missing_row"));
  });
});
