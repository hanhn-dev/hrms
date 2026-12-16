import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { opsDeskHref, parseOpsDeskQuery } from "./parse-query.ts";

describe("parseOpsDeskQuery", () => {
  it("defaults empty params", () => {
    assert.deepEqual(parseOpsDeskQuery({}), {
      employee: null,
      feature: null,
    });
  });

  it("trims and caps employment number", () => {
    const long = "x".repeat(60);
    assert.equal(parseOpsDeskQuery({ employee: ` ${long} ` }).employee?.length, 50);
  });
});

describe("opsDeskHref", () => {
  it("omits empty search", () => {
    assert.equal(opsDeskHref(10, { employee: null, feature: null }), "/employers/10/ops-desk");
  });

  it("includes employee and feature", () => {
    assert.equal(
      opsDeskHref(10, { employee: "E1", feature: "leave" }),
      "/employers/10/ops-desk?employee=E1&feature=leave",
    );
  });
});
