import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  consoleEntityHref,
  employeeAreaHref,
  employeeSectionHref,
  employerHref,
  employerScreenHref,
} from "./hrefs.ts";

describe("console search hrefs", () => {
  it("builds employee, related, and entity destinations", () => {
    assert.equal(employeeAreaHref(10, "E 1", "profile"), "/employers/10/employees/E%201");
    assert.equal(employeeAreaHref(10, "E100", "leave"), "/employers/10/employees/E100/leave");
    assert.equal(
      employeeSectionHref(10, "E100", 7),
      "/employers/10/employees/E100/sections/7",
    );
    assert.equal(
      consoleEntityHref(10, { kind: "role", roleId: 3 }),
      "/employers/10/roles?roleId=3",
    );
    assert.equal(employerHref(10), "/employers/10");
    assert.equal(employerScreenHref(10, "/workflows"), "/employers/10/workflows");
    assert.equal(employerHref(0), "/employers/0");
  });

  it("rejects an empty employment number", () => {
    assert.equal(employeeAreaHref(10, "  ", "history"), null);
    assert.equal(employerHref(-1), null);
  });
});
