import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { buildReproducePlan, buildReproduceToolLinks } from "./reproduce-plan.ts";

describe("buildReproducePlan", () => {
  it("builds steps and SQL for a duplicate-row database error", () => {
    const plan = buildReproducePlan({
      message: "Record already exists",
      layer: "database",
      conditionSummary: "Emitted when a duplicate / uniqueness check fails.",
      conditionExcerpt: `
        IF EXISTS (SELECT 1 FROM tAdvanceTypeDetails WHERE EmployerId = @EmployerId AND AdvanceType = @AdvanceType)
        BEGIN
          SELECT @Errormessage = 'Record already exists'
        END
      `,
      tables: ["tAdvanceTypeDetails"],
      procedureName: "SP_Advances_InsUpdAdvanceTypeDetails",
      featureHint: null,
      employerId: 10,
      employmentNumber: "E100",
    });

    assert.match(plan.goal, /Record already exists/);
    assert.ok(plan.preconditions.some((item) => item.kind === "duplicate_row"));
    assert.ok(plan.steps.some((step) => /conflicting row/i.test(step.title + step.detail)));
    assert.ok(plan.suggestedSql.some((sql) => /tAdvanceTypeDetails/i.test(sql)));
    assert.ok(plan.toolLinks.some((link) => link.label === "Ops Desk"));
    assert.ok(plan.toolLinks.some((link) => link.href.includes("/data-fix")));
  });
});

describe("buildReproduceToolLinks", () => {
  it("returns nothing without employer id", () => {
    assert.deepEqual(
      buildReproduceToolLinks({
        employerId: null,
        featureHint: "leave",
        procedureName: "SP_Foo",
        tables: [],
      }),
      [],
    );
  });

  it("includes feature and employee on Ops Desk", () => {
    const links = buildReproduceToolLinks({
      employerId: 3,
      featureHint: "login",
      procedureName: "SP_Login",
      tables: ["TUsers"],
      employmentNumber: "A1",
    });
    const ops = links.find((link) => link.label === "Ops Desk");
    assert.ok(ops?.href.includes("feature=login"));
    assert.ok(ops?.href.includes("employee=A1"));
  });
});
