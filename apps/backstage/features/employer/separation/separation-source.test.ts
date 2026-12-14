import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  clearanceStatusLabel,
  parseSeparationStatus,
  parseSeparationTab,
  separationHref,
} from "./separation-source.ts";

describe("parseSeparationTab", () => {
  it("accepts known tabs and falls back to resignations", () => {
    assert.equal(parseSeparationTab("fnf"), "fnf");
    assert.equal(parseSeparationTab("CONFIG"), "config");
    assert.equal(parseSeparationTab("other"), "resignations");
    assert.equal(parseSeparationTab(undefined), "resignations");
  });
});

describe("parseSeparationStatus", () => {
  it("accepts known filters and falls back to all", () => {
    assert.equal(parseSeparationStatus("pending"), "pending");
    assert.equal(parseSeparationStatus("none"), "none");
    assert.equal(parseSeparationStatus("nope"), "all");
    assert.equal(parseSeparationStatus(undefined), "all");
  });
});

describe("separationHref", () => {
  it("owns tab, page, search, and status", () => {
    assert.equal(separationHref(10), "/employers/10/separation");
    assert.equal(
      separationHref(10, { tab: "fnf", page: 2, q: "00008", status: "pending" }),
      "/employers/10/separation?tab=fnf&status=pending&q=00008&page=2",
    );
  });
});

describe("clearanceStatusLabel", () => {
  it("labels stored clearance codes", () => {
    assert.equal(clearanceStatusLabel("P"), "Pending");
    assert.equal(clearanceStatusLabel(""), "—");
  });
});
