import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  incidentTraceHref,
  parseIncidentTraceQuery,
} from "./parse-query.ts";

describe("parseIncidentTraceQuery", () => {
  it("defaults to all features and no employee", () => {
    assert.deepEqual(parseIncidentTraceQuery({}), {
      employee: null,
      feature: "all",
    });
  });

  it("keeps an unknown feature so primitives can still run", () => {
    assert.equal(
      parseIncidentTraceQuery({ feature: "payroll", employee: " E100 " }).feature,
      "payroll",
    );
    assert.equal(
      parseIncidentTraceQuery({ feature: "payroll", employee: " E100 " }).employee,
      "E100",
    );
  });

  it("builds a shareable href", () => {
    assert.equal(
      incidentTraceHref(12, { employee: "E100", feature: "leave" }),
      "/employers/12/incident-trace?employee=E100&feature=leave",
    );
    assert.equal(
      incidentTraceHref(12, { employee: null, feature: "all" }),
      "/employers/12/incident-trace",
    );
  });
});
