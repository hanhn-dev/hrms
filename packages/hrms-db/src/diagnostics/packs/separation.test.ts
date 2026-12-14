import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { analyzeDueDeactivations, analyzeSeparation } from "./separation.ts";

const base = {
  employerId: 10,
  employmentNumber: "00008",
  isActive: "Y",
  userActive: "Y",
  resignations: [],
  terminations: [],
  workflows: [],
  autoAttempts: [],
  fnf: [],
  blockers: [],
  pullbackDate: null,
  now: new Date("2026-12-11T00:00:00.000Z"),
};

describe("analyzeSeparation", () => {
  it("returns no findings for empty input", () => {
    assert.deepEqual(analyzeSeparation(base), []);
  });

  it("flags a past LWD that is still active", () => {
    const findings = analyzeSeparation({
      ...base,
      resignations: [
        {
          resignationDetailId: 7714,
          approveStatus: "Approved",
          isClosed: false,
          lastWorkingDate: "2026-12-01T00:00:00.000Z",
        },
      ],
      workflows: [
        {
          requestType: "ResignationDetails",
          approveStatus: "C",
          isDeleted: false,
          managerActive: "Y",
          transId: 1,
        },
      ],
    });
    assert.ok(findings.some((row) => row.checkId === "lwd-still-active"));
  });

  it("flags an approved exit with no workflow", () => {
    const findings = analyzeSeparation({
      ...base,
      resignations: [
        {
          resignationDetailId: 10,
          approveStatus: "Approved",
          isClosed: false,
          lastWorkingDate: "2026-12-31T00:00:00.000Z",
        },
      ],
    });
    assert.ok(findings.some((row) => row.checkId === "missing-workflow"));
  });

  it("reports an approved pullback with case status and date", () => {
    const findings = analyzeSeparation({
      ...base,
      resignations: [
        {
          resignationDetailId: 7714,
          approveStatus: "Approved",
          isClosed: false,
          lastWorkingDate: null,
        },
      ],
      workflows: [
        {
          requestType: "ResignationDetails",
          approveStatus: "C",
          isDeleted: false,
          managerActive: "Y",
          transId: 1,
        },
        {
          requestType: "ResignationPullback",
          approveStatus: "C",
          isDeleted: false,
          managerActive: "Y",
          transId: 2,
        },
      ],
      pullbackDate: "2026-11-01T00:00:00.000Z",
    });
    const hit = findings.find((row) => row.checkId === "pullback-state");
    assert.ok(hit);
    assert.match(hit.summary, /Approved/);
    assert.match(hit.summary, /2026-11-01/);
  });

  it("flags both open exits, failed auto-deactivation, and blockers", () => {
    const findings = analyzeSeparation({
      ...base,
      resignations: [
        {
          resignationDetailId: 1,
          approveStatus: "Approved",
          isClosed: false,
          lastWorkingDate: null,
        },
      ],
      terminations: [
        { terminationDetailId: 2, approveStatus: "Initiated", isClosed: false },
      ],
      workflows: [
        {
          requestType: "ResignationDetails",
          approveStatus: "C",
          isDeleted: false,
          managerActive: "Y",
          transId: 1,
        },
      ],
      autoAttempts: [{ status: "Failed", failedReason: "Assets allocated" }],
      blockers: [{ requestType: "AssetAllocation", employeeName: "Ada" }],
    });
    assert.ok(findings.some((row) => row.checkId === "both-open"));
    assert.ok(findings.some((row) => row.checkId === "auto-deactivation-failed"));
    assert.ok(findings.some((row) => row.checkId === "deactivation-blockers"));
  });
});

describe("analyzeDueDeactivations", () => {
  it("returns nothing when the count is zero", () => {
    assert.deepEqual(
      analyzeDueDeactivations({ employerId: 10, totalCount: 0, rows: [] }),
      [],
    );
  });

  it("caps evidence for due deactivations", () => {
    const findings = analyzeDueDeactivations({
      employerId: 10,
      totalCount: 2,
      rows: [
        {
          kind: "resignation",
          caseId: 1,
          employmentNumber: "00008",
          fullName: "Ada",
          lastWorkingDate: "2026-12-01",
        },
      ],
    });
    assert.equal(findings[0]?.checkId, "due-deactivations");
    assert.equal(findings[0]?.links[0]?.href, "/employers/10/separation?tab=deactivations");
  });
});
