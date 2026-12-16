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

  it("opens a matching screen on employer 10 when overview has no employer context", () => {
    const hits = assembleConsoleHits("inspector", emptyConsoleSearch(), null);
    assert.ok(
      hits.some(
        (hit) =>
          hit.group === "screens" &&
          hit.title === "Inspector" &&
          hit.href === "/employers/10/inspector" &&
          hit.employerId === 10,
      ),
    );
  });

  it("lists role-filtered app pages alongside empty SQL results", () => {
    const hits = assembleConsoleHits("wiki", emptyConsoleSearch(), null, [], [
      "Backstage.Employers",
    ]);
    assert.ok(
      hits.some(
        (hit) =>
          hit.group === "pages" && hit.title === "Wiki" && hit.href === "/wiki" && hit.employerId == null,
      ),
    );
    assert.equal(
      assembleConsoleHits("azure", emptyConsoleSearch(), null, [], ["Backstage.Employers"]).some(
        (hit) => hit.group === "pages" && hit.href === "/azure",
      ),
      false,
    );
    assert.ok(
      assembleConsoleHits("azure", emptyConsoleSearch(), null, [], ["Backstage.Admin"]).some(
        (hit) => hit.group === "pages" && hit.href === "/azure",
      ),
    );
  });

  it("links a resignation id to the case detail", () => {
    const records = emptyConsoleSearch();
    records.separations = [
      {
        kind: "resignation",
        caseId: 7714,
        employerId: 10,
        employerName: "Acme",
        employmentNumber: "00008",
        employeeName: "Ada Lovelace",
        approveStatus: "Pullback",
      },
    ];
    const hits = assembleConsoleHits("7714", records, 10);
    assert.ok(
      hits.some((hit) => hit.href === "/employers/10/separation/resignations/7714"),
    );
  });

  it("opens the employee Separation tab for an employment number plus separation", () => {
    const records = emptyConsoleSearch();
    records.employees = [
      {
        employeeId: 4,
        employerId: 10,
        employerName: "Acme",
        employmentNumber: "00008",
        fullName: "Ada Lovelace",
        workEmail: "ada@example.com",
        employeeStatus: "Active",
      },
    ];
    const hits = assembleConsoleHits("00008 separation", records, 10);
    assert.ok(hits.some((hit) => hit.href === "/employers/10/employees/00008/separation"));
  });

  it("opens a feature troubleshooting page for a matching guide title", () => {
    const hits = assembleConsoleHits("travel requests", emptyConsoleSearch(), 10, [
      {
        slug: "travel/travel-requests",
        title: "Travel Requests",
        menu: "Travel",
        submenu: "Travel Requests",
      },
    ]);
    assert.ok(
      hits.some(
        (hit) =>
          hit.group === "features" &&
          hit.href === "/employers/10/features/travel/travel-requests",
      ),
    );
    assert.equal(
      assembleConsoleHits("travel requests", emptyConsoleSearch(), null, [
        {
          slug: "travel/travel-requests",
          title: "Travel Requests",
          menu: "Travel",
        },
      ]).some((hit) => hit.group === "features"),
      false,
    );
  });

  it("opens the employee Separation tab when the query names separation", () => {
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
    const hits = assembleConsoleHits("separation", records, 10);
    assert.ok(hits.some((hit) => hit.href === "/employers/10/employees/E100/separation"));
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
