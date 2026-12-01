import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { __catalogueOptionTest, staticOptionMap } from "./catalogue.ts";
import type { CatalogueField } from "./types.ts";

const { bindLookupSql, optionMapFromRows, parseStaticOptionArray } =
  __catalogueOptionTest;

describe("parseStaticOptionArray", () => {
  it("parses ID/Value option arrays", () => {
    const map = parseStaticOptionArray(
      '[{"ID":"1","Value":"Married"},{"ID":"2","Value":"Single"}]',
    );
    assert.equal(map?.get("1"), "Married");
    assert.equal(map?.get("2"), "Single");
  });

  it("returns null for SQL text", () => {
    assert.equal(
      parseStaticOptionArray("SELECT Id AS ID, Name AS Value FROM dbo.TFoo"),
      null,
    );
  });
});

describe("bindLookupSql", () => {
  it("replaces ? and named tokens", () => {
    assert.equal(
      bindLookupSql("SELECT 1 WHERE EmployerId = ?", {
        employerId: 42,
        countryId: 1,
        employeeId: 9,
      }),
      "SELECT 1 WHERE EmployerId = 42",
    );
    assert.equal(
      bindLookupSql(
        "SELECT 1 WHERE EmployerId = @EmployerId AND CountryId = @CountryId",
        { employerId: 42, countryId: 7, employeeId: 9 },
      ),
      "SELECT 1 WHERE EmployerId = 42 AND CountryId = 7",
    );
  });
});

describe("optionMapFromRows", () => {
  it("maps ID/Value rows", () => {
    const map = optionMapFromRows([
      { ID: 1, Value: "Married" },
      { id: "2", Value: "Single" },
    ]);
    assert.equal(map.get("1"), "Married");
    assert.equal(map.get("2"), "Single");
  });
});

describe("staticOptionMap", () => {
  it("indexes by db column, field name, and display text", () => {
    const fields: CatalogueField[] = [
      {
        fieldId: 1,
        fieldName: "MaritalStatus",
        displayText: "Marital Status",
        displayOrder: 1,
        dbColumn: "MaritalStatus",
        fieldEntity: "System",
        fieldTypeId: 2,
        fieldTypeJsonSql: '[{"ID":"1","Value":"Single"},{"ID":"2","Value":"Married"}]',
      },
    ];
    const maps = staticOptionMap(fields);
    assert.equal(maps.get("MaritalStatus")?.get("2"), "Married");
    assert.equal(maps.get("Marital Status")?.get("1"), "Single");
  });
});
