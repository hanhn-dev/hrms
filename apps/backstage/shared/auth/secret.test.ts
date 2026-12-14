import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { resolveAuthSecret } from "./secret.ts";

describe("resolveAuthSecret", () => {
  it("returns a trimmed secret when set", () => {
    assert.equal(resolveAuthSecret({ AUTH_SECRET: "  abc  " }), "abc");
  });

  it("returns undefined when missing or blank", () => {
    assert.equal(resolveAuthSecret({}), undefined);
    assert.equal(resolveAuthSecret({ AUTH_SECRET: "" }), undefined);
    assert.equal(resolveAuthSecret({ AUTH_SECRET: "   " }), undefined);
  });
});
