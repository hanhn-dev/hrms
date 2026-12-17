import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { describeErrorOrigin } from "./origin.ts";
import type { ErrorCatalogEntry } from "./types.ts";

function entry(partial: Partial<ErrorCatalogEntry> & Pick<ErrorCatalogEntry, "path" | "layer">): ErrorCatalogEntry {
  return {
    id: "x",
    message: "boom",
    line: 10,
    sourceRoot: "source",
    snippet: "",
    conditionSummary: "",
    conditionExcerpt: "",
    featureHint: null,
    functionName: null,
    procedureName: null,
    tables: [],
    ...partial,
  };
}

describe("describeErrorOrigin", () => {
  it("names stored procedures", () => {
    const origin = describeErrorOrigin(
      entry({
        layer: "database",
        path: "HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Foo_Bar.sql",
        procedureName: "SP_Foo_Bar",
      }),
    );
    assert.equal(origin.kind, "Database stored procedure / function");
    assert.equal(origin.name, "SP_Foo_Bar");
  });

  it("names API handlers", () => {
    const origin = describeErrorOrigin(
      entry({
        layer: "api",
        path: "HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/Handlers/UpdateSetup.js",
      }),
    );
    assert.equal(origin.kind, "API handler / service");
    assert.equal(origin.name, "UpdateSetup");
  });

  it("names UI components", () => {
    const origin = describeErrorOrigin(
      entry({
        layer: "ui",
        path: "HRMS.Web/HRMS.Web/HRM/MyDetails_React/src/components/BankForm.tsx",
      }),
    );
    assert.equal(origin.kind, "UI module / component");
    assert.equal(origin.name, "BankForm");
  });
});
