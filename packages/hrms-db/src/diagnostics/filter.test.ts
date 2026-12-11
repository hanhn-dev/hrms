import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  diagnosticScopeOf,
  normalizeFeatureFilter,
  selectDiagnosticPacks,
} from "./filter.ts";
import { listDiagnosticPacks } from "./registry.ts";

describe("selectDiagnosticPacks", () => {
  it("treats a blank feature filter as all", () => {
    assert.equal(normalizeFeatureFilter(""), "all");
    assert.equal(normalizeFeatureFilter(" Leave "), "leave");
  });

  it("uses employer scope when no employee is supplied", () => {
    assert.equal(diagnosticScopeOf(null), "employer");
    assert.equal(diagnosticScopeOf("E100"), "employee");
  });

  it("always includes primitives when filtering by feature tag", () => {
    const selected = selectDiagnosticPacks(listDiagnosticPacks(), {
      employmentNumber: "E100",
      feature: "leave",
    });
    const ids = selected.map((pack) => pack.id);
    assert.ok(ids.includes("primitive-subject"));
    assert.ok(ids.includes("leave"));
    assert.equal(ids.includes("login"), false);
    assert.equal(ids.includes("access"), false);
  });

  it("keeps primitives when the feature has no pack", () => {
    const selected = selectDiagnosticPacks(listDiagnosticPacks(), {
      employmentNumber: "E100",
      feature: "payroll",
    });
    assert.ok(selected.every((pack) => pack.alwaysOn));
    assert.ok(selected.some((pack) => pack.id === "primitive-select-starter"));
  });

  it("omits employee-only packs for an employer-only run", () => {
    const selected = selectDiagnosticPacks(listDiagnosticPacks(), {
      feature: "all",
    });
    const ids = selected.map((pack) => pack.id);
    assert.equal(ids.includes("leave"), false);
    assert.equal(ids.includes("login"), false);
    assert.equal(ids.includes("my-details"), false);
    assert.ok(ids.includes("menu"));
    assert.ok(ids.includes("uploads"));
    assert.ok(ids.includes("primitive-recent-errors"));
  });

  it("includes employer packs when an employee is supplied", () => {
    const selected = selectDiagnosticPacks(listDiagnosticPacks(), {
      employmentNumber: "E100",
      feature: "all",
    });
    const ids = selected.map((pack) => pack.id);
    assert.ok(ids.includes("leave"));
    assert.ok(ids.includes("menu"));
    assert.ok(ids.includes("my-details"));
  });
});
