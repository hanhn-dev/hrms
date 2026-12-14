import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { getCurrentFeatureDocs } from "@/lib/guides";
import {
  isProcedureName,
  isSimpleIdentifier,
  isTableName,
  parseFeatureGuide,
} from "./parse-guide.ts";

const SAMPLE = `
# Separation Tasks

## Overview

HR records a resignation and later deactivates the employee.

## Stored procedures & tables involved

| Object | Purpose |
|---|---|
| [\`SP_SEP_AddResignationDetails\`](/docs/database/hrms/SP_SEP_AddResignationDetails) | Inserts \`TResignationDetails\` |
| \`TResignationDetails\`, \`TSeparationType\`, \`tLeaveBalance\` | Core tables |
| \`DROP TABLE Students;--\` | rejected |
| \`TEmployee*\` | wildcard |

## Table relationships

\`\`\`mermaid
erDiagram
  TEmployee ||--o{ TResignationDetails : "EmployeeId (FK)"
  TResignation ||--o{ TResignationDetails : "ResignationId (FK)"
\`\`\`

## Known gaps

- Approver rows have **no** canonical table script.
  They stay out of the diagram.
- Deactivation can be blocked by open assets.
`;

describe("parseFeatureGuide", () => {
  it("reads overview, gaps, tables, and procedures", () => {
    const parsed = parseFeatureGuide(SAMPLE);
    assert.match(parsed.overview, /resignation/i);
    assert.deepEqual(parsed.knownGaps, [
      "Approver rows have no canonical table script. They stay out of the diagram.",
      "Deactivation can be blocked by open assets.",
    ]);
    assert.ok(parsed.tables.includes("TResignationDetails"));
    assert.ok(parsed.tables.includes("TSeparationType"));
    assert.ok(parsed.tables.includes("tLeaveBalance"));
    assert.ok(parsed.tables.includes("TEmployee"));
    assert.ok(parsed.tables.includes("TResignation"));
    assert.equal(parsed.tables.includes("DROP TABLE Students;--"), false);
    assert.equal(
      parsed.procedures.some((item) => item.name === "SP_SEP_AddResignationDetails"),
      true,
    );
    assert.equal(
      parsed.procedures.find((item) => item.name === "SP_SEP_AddResignationDetails")
        ?.database,
      "hrms",
    );
  });

  it("returns empty structures for empty input", () => {
    assert.deepEqual(parseFeatureGuide(""), {
      overview: "",
      knownGaps: [],
      tables: [],
      procedures: [],
    });
    assert.deepEqual(parseFeatureGuide("   "), {
      overview: "",
      knownGaps: [],
      tables: [],
      procedures: [],
    });
  });

  it("rejects names that are not simple identifiers", () => {
    assert.equal(isSimpleIdentifier("TEmployee"), true);
    assert.equal(isSimpleIdentifier("TEmployee;DROP"), false);
    assert.equal(isSimpleIdentifier("dbo.TEmployee"), false);
    assert.equal(isTableName("TEmployee]; DROP TABLE TEmployee;--"), false);
    assert.equal(isTableName("The"), false);
    assert.equal(isTableName("Termination"), false);
    assert.equal(isTableName("tLeaveBalance"), true);
    assert.equal(isTableName("TResignationDetails"), true);
    assert.equal(isProcedureName("SP_SEP_AddResignationDetails"), true);
    assert.equal(isProcedureName("SP_SEP_Add;DROP"), false);
  });

  it("parses the published Separation Tasks guide", () => {
    const file = path.join(
      process.cwd(),
      "content",
      "guides",
      "separation",
      "separation-tasks.md",
    );
    const parsed = parseFeatureGuide(readFileSync(file, "utf8"));
    assert.ok(parsed.tables.includes("TResignationDetails"));
    assert.ok(parsed.tables.includes("TTerminationDetail"));
    assert.ok(
      parsed.procedures.some((item) => item.name === "SP_SEP_DeActivateEmployee"),
    );
    assert.ok(parsed.knownGaps.length > 0);
  });

  it("parses every current guide without throwing", () => {
    const docs = getCurrentFeatureDocs();
    assert.ok(docs.length >= 200);
    for (const doc of docs) {
      const parsed = parseFeatureGuide(doc.content);
      assert.equal(Array.isArray(parsed.tables), true);
      assert.equal(Array.isArray(parsed.procedures), true);
      for (const table of parsed.tables) {
        assert.equal(isSimpleIdentifier(table), true);
      }
    }
  });
});
