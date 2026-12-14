import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { diagnosticPackById, listDiagnosticPacks } from "./registry.ts";
import { DIAGNOSTIC_FEATURES } from "./types.ts";

describe("diagnostic registry", () => {
  it("registers unique pack ids", () => {
    const packs = listDiagnosticPacks();
    const ids = packs.map((pack) => pack.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(packs.length >= 14);
  });

  it("includes always-on primitives and v1 feature packs", () => {
    const packs = listDiagnosticPacks();
    const primitives = packs.filter((pack) => pack.alwaysOn);
    assert.deepEqual(
      primitives.map((pack) => pack.id).sort(),
      [
        "primitive-env-compare",
        "primitive-recent-errors",
        "primitive-select-starter",
        "primitive-subject",
        "primitive-value-search",
      ].sort(),
    );
    for (const id of [
      "access",
      "login",
      "workflows",
      "uploads",
      "leave",
      "fields",
      "settings",
      "menu",
      "my-details",
      "separation",
    ]) {
      assert.ok(diagnosticPackById(id), `missing pack ${id}`);
    }
  });

  it("exposes feature tags for the shell filter", () => {
    const ids = DIAGNOSTIC_FEATURES.map((feature) => feature.id);
    assert.ok(ids.includes("all"));
    assert.ok(ids.includes("leave"));
    assert.ok(ids.includes("my-details"));
  });

  it("gives every pack at least one check and a scope", () => {
    for (const pack of listDiagnosticPacks()) {
      assert.ok(pack.checks.length > 0, pack.id);
      assert.ok(pack.scopes.length > 0, pack.id);
      assert.ok(pack.feature.length > 0, pack.id);
    }
  });
});
