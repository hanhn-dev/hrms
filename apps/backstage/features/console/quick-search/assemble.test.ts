import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { emptyConsoleSearch } from "@hrms/db";
import { assembleConsoleHits } from "./assemble.ts";
import { rankConsoleHits } from "./rank.ts";

describe("assembleConsoleHits", () => {
  it("lists the employee and related pages for an employment number", () => {
    const records = emptyConsoleSearch();
    records.employees = [
      {
        employeeId: 4,
        employerId: 10,
        employerName: "Acme",
        employmentNumber: "E100",
        fullName: "Ada Lovelace",
        workEmail: "ada@example.com",
        employeeStatus: "Active",
      },
    ];
    const hits = assembleConsoleHits("E100", records, null);
    assert.equal(hits[0]?.href, "/employers/10/employees/E100");
    assert.equal(hits[0]?.group, "employees");
    assert.ok(hits.some((hit) => hit.href === "/employers/10/employees/E100/leave"));
    assert.ok(hits.some((hit) => hit.group === "related"));
  });

  it("adds current-employer screen shortcuts and ranks them after records", () => {
    const records = emptyConsoleSearch();
    records.roles = [
      {
        roleId: 3,
        roleName: "HR Admin",
        roleType: "Admin",
        employerId: 10,
        employerName: "Acme",
        isDefault: false,
      },
    ];
    const hits = assembleConsoleHits("roles", records, 10);
    assert.ok(hits.some((hit) => hit.href === "/employers/10/roles?roleId=3"));
    assert.ok(hits.some((hit) => hit.group === "screens" && hit.href === "/employers/10/roles"));
  });

  it("returns no hits when every list is empty and the query names no screen", () => {
    assert.deepEqual(assembleConsoleHits("zz", emptyConsoleSearch(), null), []);
  });
});

describe("rankConsoleHits", () => {
  it("puts the current employer first", () => {
    const ranked = rankConsoleHits(
      [
        {
          id: "a",
          group: "employees",
          title: "Other",
          subtitle: "",
          href: "/employers/2/employees/A",
          employerId: 2,
        },
        {
          id: "b",
          group: "employees",
          title: "Current",
          subtitle: "",
          href: "/employers/10/employees/B",
          employerId: 10,
        },
      ],
      "Current",
      10,
    );
    assert.equal(ranked[0]?.id, "b");
  });
});
