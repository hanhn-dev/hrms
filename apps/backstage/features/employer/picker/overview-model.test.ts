import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ModuleFeatureRow, ModuleFeatureSummary, TenantTotals } from "@hrms/db";
import {
  coreModuleCount,
  filterModules,
  formatCount,
  moduleHighlights,
  overviewHeadline,
  percentOf,
  rankModules,
} from "./overview-model.ts";

const modules: ModuleFeatureRow[] = [
  { moduleId: 1, moduleName: "My Details", featureCount: 4, employerCount: 220 },
  { moduleId: 19, moduleName: "Admin Configuration", featureCount: 20, employerCount: 220 },
  { moduleId: 30, moduleName: "Task Management", featureCount: 14, employerCount: 14 },
  { moduleId: 38, moduleName: "Alumni Portal", featureCount: 4, employerCount: 5 },
];

const summary: ModuleFeatureSummary = {
  moduleCount: 4,
  featureCount: 40,
  unassignedFeatureCount: 3,
  modules,
};

const totals: TenantTotals = {
  employerCount: 244,
  activeEmployerCount: 224,
  activeEmployeeCount: 18494,
  pendingEmployeeCount: 818,
  inactiveEmployeeCount: 8809,
};

describe("percentOf", () => {
  it("rounds to a whole percent and caps at 100", () => {
    assert.equal(percentOf(220, 224), 98);
    assert.equal(percentOf(300, 224), 100);
  });

  it("returns 0 for an empty whole or part", () => {
    assert.equal(percentOf(5, 0), 0);
    assert.equal(percentOf(0, 10), 0);
  });
});

describe("rankModules", () => {
  it("orders by the key descending, ties by name, and honours the limit", () => {
    assert.deepEqual(
      rankModules(modules, "employerCount", 3).map((row) => row.moduleName),
      ["Admin Configuration", "My Details", "Task Management"],
    );
    assert.deepEqual(
      rankModules(modules, "featureCount").map((row) => row.moduleId),
      [19, 30, 38, 1],
    );
  });

  it("returns an empty list for no modules", () => {
    assert.deepEqual(rankModules([], "featureCount"), []);
  });
});

describe("filterModules", () => {
  it("matches every word against the name or id, ignoring case", () => {
    assert.deepEqual(
      filterModules(modules, "task MAN").map((row) => row.moduleId),
      [30],
    );
    assert.deepEqual(
      filterModules(modules, "19").map((row) => row.moduleName),
      ["Admin Configuration"],
    );
  });

  it("returns every module for an empty or one-character search", () => {
    assert.equal(filterModules(modules, "").length, 4);
    assert.equal(filterModules(modules, "a").length, 4);
  });
});

describe("coreModuleCount", () => {
  it("counts modules licensed by at least 90% of active employers", () => {
    assert.equal(coreModuleCount(modules, 224), 2);
  });

  it("returns 0 when there are no active employers", () => {
    assert.equal(coreModuleCount(modules, 0), 0);
  });
});

describe("overviewHeadline", () => {
  it("formats every count with thousands separators", () => {
    assert.equal(
      overviewHeadline(summary, totals),
      "4 modules and 40 features serving 224 active employers and 18,494 active employees.",
    );
    assert.equal(formatCount(1234567), "1,234,567");
  });
});

describe("moduleHighlights", () => {
  it("picks the most adopted, largest, and least adopted modules", () => {
    assert.deepEqual(moduleHighlights(summary), [
      { label: "Most adopted", moduleName: "Admin Configuration", detail: "220 employers" },
      { label: "Largest module", moduleName: "Admin Configuration", detail: "20 features" },
      { label: "Least adopted", moduleName: "Alumni Portal", detail: "5 employers" },
    ]);
  });

  it("returns nothing when there are no modules", () => {
    assert.deepEqual(moduleHighlights({ ...summary, moduleCount: 0, modules: [] }), []);
  });
});
