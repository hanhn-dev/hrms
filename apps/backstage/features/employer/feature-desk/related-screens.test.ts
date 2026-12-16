import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  incidentTraceHref,
  opsDeskRelatedHref,
  relatedConsoleScreens,
} from "./related-screens.ts";

describe("relatedConsoleScreens", () => {
  it("links L&A Tasks to leave balances when an employee is set", () => {
    const links = relatedConsoleScreens({
      employerId: 10,
      slug: "leave-and-attendance/l-a-tasks",
      menu: "Leave & Attendance",
      employee: "E100",
    });
    assert.ok(links.some((item) => item.href === "/employers/10/employees/E100/leave"));
    assert.ok(links.some((item) => item.href === "/employers/10/workflows"));
  });

  it("links Separation Tasks to the Separation console", () => {
    const links = relatedConsoleScreens({
      employerId: 10,
      slug: "separation/separation-tasks",
      menu: "Separation",
    });
    assert.ok(links.some((item) => item.href === "/employers/10/separation"));
  });

  it("still offers logs when the feature has no dedicated screen", () => {
    const links = relatedConsoleScreens({
      employerId: 10,
      slug: "payroll/income-tax-declaration",
      menu: "PayRoll",
    });
    assert.ok(links.some((item) => item.href === "/employers/10/logs"));
    assert.ok(links.some((item) => item.href === "/employers/10/ops-desk"));
    assert.equal(
      links.some((item) => item.href.includes("/leave")),
      false,
    );
  });
});

describe("incidentTraceHref", () => {
  it("keeps the employee number on the trace link", () => {
    assert.equal(
      incidentTraceHref(10, "E100"),
      "/employers/10/incident-trace?employee=E100",
    );
    assert.equal(incidentTraceHref(10), "/employers/10/incident-trace");
  });
});

describe("opsDeskRelatedHref", () => {
  it("keeps the employee number on the Ops Desk link", () => {
    assert.equal(
      opsDeskRelatedHref(10, "E100"),
      "/employers/10/ops-desk?employee=E100",
    );
    assert.equal(opsDeskRelatedHref(10), "/employers/10/ops-desk");
  });
});
