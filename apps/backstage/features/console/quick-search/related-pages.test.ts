import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  employmentNumberMatches,
  matchingEmployeeSections,
  matchingRelatedPages,
  relatedTargets,
} from "./related-pages.ts";

const employees = [
  { employerId: 10, employmentNumber: "E100" },
  { employerId: 11, employmentNumber: "E1009" },
  { employerId: 12, employmentNumber: "A200" },
  { employerId: 13, employmentNumber: "E1001" },
];

describe("relatedTargets", () => {
  it("adds every related page for an employment number match", () => {
    const targets = relatedTargets("E100", employees);
    const numbers = [...new Set(targets.map((target) => target.employee.employmentNumber))];
    assert.deepEqual(numbers, ["E100", "E1009", "E1001"]);
    assert.equal(targets.filter((target) => target.employee.employmentNumber === "E100").length, 9);
    assert.equal(targets[0]?.area, "profile");
  });

  it("keeps only the named page when the query mentions one", () => {
    const targets = relatedTargets("leave", employees);
    assert.ok(targets.length > 0);
    assert.ok(targets.every((target) => target.area === "leave"));
    assert.equal(new Set(targets.map((target) => target.employee.employmentNumber)).size, 4);
  });

  it("matches a misspelled related page name", () => {
    const targets = relatedTargets("histroy", employees);
    assert.ok(targets.length > 0);
    assert.ok(targets.every((target) => target.area === "history"));
  });

  it("adds a matching section for employee hits", () => {
    const targets = relatedTargets("Bank", employees);
    assert.ok(targets.some((target) => target.sectionId === 7 && target.label === "Bank Details"));
  });

  it("returns nothing useful for a blank query", () => {
    assert.deepEqual(relatedTargets("", employees), []);
    assert.equal(employmentNumberMatches("E100", "E"), false);
    assert.deepEqual(matchingRelatedPages("x"), []);
    assert.deepEqual(matchingEmployeeSections(""), []);
  });
});
