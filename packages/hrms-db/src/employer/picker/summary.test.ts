import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { buildModuleFeatureSummary, buildTenantTotals } from "./summary.ts";

describe("buildModuleFeatureSummary", () => {
  it("orders modules by display order, unset last, then name, and trims names", () => {
    const summary = buildModuleFeatureSummary(
      [
        { ModuleId: 30, ModuleName: "Task Management", DisplayOrder: null, FeatureCount: 14, EmployerCount: 14 },
        {
          ModuleId: 14,
          ModuleName: "Reports & Analytics ",
          DisplayOrder: 0,
          FeatureCount: BigInt(6),
          EmployerCount: BigInt(193),
        },
        { ModuleId: 20, ModuleName: "Leave & Attendance", DisplayOrder: 1, FeatureCount: 7, EmployerCount: 212 },
        { ModuleId: 23, ModuleName: "Asset Management", DisplayOrder: 0, FeatureCount: 2 },
      ],
      { LinkedCount: 25, UnassignedCount: BigInt(29) },
    );
    assert.deepEqual(
      summary.modules.map((row) => [row.moduleName, row.featureCount, row.employerCount]),
      [
        ["Asset Management", 2, 0],
        ["Reports & Analytics", 6, 193],
        ["Leave & Attendance", 7, 212],
        ["Task Management", 14, 14],
      ],
    );
    assert.equal(summary.moduleCount, 4);
    assert.equal(summary.featureCount, 25);
    assert.equal(summary.unassignedFeatureCount, 29);
  });

  it("uses the database totals so a menu shared by two modules counts once", () => {
    const summary = buildModuleFeatureSummary(
      [
        { ModuleId: 1, ModuleName: "A", DisplayOrder: 1, FeatureCount: 3 },
        { ModuleId: 2, ModuleName: "B", DisplayOrder: 2, FeatureCount: 3 },
      ],
      { LinkedCount: 5, UnassignedCount: 0 },
    );
    assert.equal(summary.featureCount, 5);
  });

  it("returns zeros and no modules for empty input", () => {
    assert.deepEqual(buildModuleFeatureSummary([], undefined), {
      moduleCount: 0,
      featureCount: 0,
      unassignedFeatureCount: 0,
      modules: [],
    });
  });
});

describe("buildTenantTotals", () => {
  it("converts bigint and null counts to numbers", () => {
    assert.deepEqual(
      buildTenantTotals({
        EmployerCount: BigInt(244),
        ActiveEmployerCount: 224,
        ActiveEmployeeCount: 18499,
        PendingEmployeeCount: null,
        InactiveEmployeeCount: BigInt(8809),
      }),
      {
        employerCount: 244,
        activeEmployerCount: 224,
        activeEmployeeCount: 18499,
        pendingEmployeeCount: 0,
        inactiveEmployeeCount: 8809,
      },
    );
  });

  it("returns zeros when the row is missing", () => {
    assert.deepEqual(buildTenantTotals(undefined), {
      employerCount: 0,
      activeEmployerCount: 0,
      activeEmployeeCount: 0,
      pendingEmployeeCount: 0,
      inactiveEmployeeCount: 0,
    });
  });
});
