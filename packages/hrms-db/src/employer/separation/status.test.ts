import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  clearanceStatusLabel,
  parseSeparationStatus,
  parseSeparationTab,
  pullbackStateLabel,
  resignationStage,
  resignationStatusLabel,
  separationStageLabel,
  terminationStage,
  workflowStatusLabel,
} from "./status.ts";

describe("parseSeparationStatus", () => {
  it("accepts known filters and falls back to all", () => {
    assert.equal(parseSeparationStatus("pending"), "pending");
    assert.equal(parseSeparationStatus("CLOSED"), "closed");
    assert.equal(parseSeparationStatus(""), "all");
    assert.equal(parseSeparationStatus("nope"), "all");
    assert.equal(parseSeparationStatus(null), "all");
  });
});

describe("parseSeparationTab", () => {
  it("accepts known tabs and falls back to resignations", () => {
    assert.equal(parseSeparationTab("fnf"), "fnf");
    assert.equal(parseSeparationTab("config"), "config");
    assert.equal(parseSeparationTab("other"), "resignations");
    assert.equal(parseSeparationTab(undefined), "resignations");
  });
});

describe("status labels", () => {
  it("labels blank resignation status and clearance codes", () => {
    assert.equal(resignationStatusLabel(null), "—");
    assert.equal(resignationStatusLabel("Approved"), "Approved");
    assert.equal(clearanceStatusLabel("P"), "Pending");
    assert.equal(clearanceStatusLabel("C"), "Cleared");
    assert.equal(clearanceStatusLabel(""), "—");
    assert.equal(workflowStatusLabel("B"), "Pulled back");
    assert.equal(workflowStatusLabel(null), "—");
  });
});

describe("resignationStage", () => {
  const now = new Date("2026-12-11T00:00:00.000Z");

  it("derives pending, pullback, notice, and closed stages", () => {
    assert.equal(
      resignationStage({
        approveStatus: "Pending",
        isClosed: false,
        lastWorkingDate: null,
        employeeActive: "Y",
        now,
      }),
      "pending",
    );
    assert.equal(
      resignationStage({
        approveStatus: "Pullback",
        isClosed: false,
        lastWorkingDate: null,
        employeeActive: "Y",
        now,
      }),
      "pullback",
    );
    assert.equal(
      resignationStage({
        approveStatus: "Approved",
        isClosed: false,
        lastWorkingDate: "2026-12-31T00:00:00.000Z",
        employeeActive: "Y",
        now,
      }),
      "serving-notice",
    );
    assert.equal(
      resignationStage({
        approveStatus: "Approved",
        isClosed: false,
        lastWorkingDate: "2026-12-01T00:00:00.000Z",
        employeeActive: "Y",
        now,
      }),
      "lwd-reached",
    );
    assert.equal(
      resignationStage({
        approveStatus: "Approved",
        isClosed: true,
        lastWorkingDate: "2026-12-01T00:00:00.000Z",
        employeeActive: "N",
        now,
      }),
      "closed",
    );
    assert.equal(separationStageLabel("serving-notice"), "Approved, serving notice");
  });

  it("treats blank status as unknown", () => {
    assert.equal(
      resignationStage({
        approveStatus: null,
        isClosed: false,
        lastWorkingDate: null,
        employeeActive: "Y",
        now,
      }),
      "unknown",
    );
  });
});

describe("terminationStage", () => {
  it("maps initiated and pullback", () => {
    assert.equal(
      terminationStage({
        approveStatus: "Initiated",
        isClosed: false,
        lastWorkingDate: "2026-12-31",
        employeeActive: "Y",
        now: new Date("2026-12-11T00:00:00.000Z"),
      }),
      "initiated",
    );
    assert.equal(
      terminationStage({
        approveStatus: "Pullback",
        isClosed: false,
        lastWorkingDate: null,
        employeeActive: "Y",
      }),
      "pullback",
    );
    assert.equal(
      terminationStage({
        approveStatus: "Initiated",
        isClosed: true,
        lastWorkingDate: null,
        employeeActive: "N",
      }),
      "closed",
    );
  });
});

describe("pullbackStateLabel", () => {
  it("maps workflow status and legacy pullback", () => {
    assert.equal(pullbackStateLabel({ workflowStatus: "C", caseStatus: "Approved" }), "Approved");
    assert.equal(pullbackStateLabel({ workflowStatus: "P", caseStatus: "Pullback" }), "Pending");
    assert.equal(pullbackStateLabel({ workflowStatus: "R", caseStatus: "Approved" }), "Declined");
    assert.equal(pullbackStateLabel({ workflowStatus: null, caseStatus: "Pullback" }), "Approved");
    assert.equal(pullbackStateLabel({ workflowStatus: null, caseStatus: "Approved" }), null);
  });
});
