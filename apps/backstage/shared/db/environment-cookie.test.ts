import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { environmentCookieOptions } from "./environment-cookie.ts";

describe("environmentCookieOptions", () => {
  it("keeps httpOnly and lax SameSite", () => {
    const options = environmentCookieOptions({ NODE_ENV: "development" });
    assert.equal(options.httpOnly, true);
    assert.equal(options.sameSite, "lax");
    assert.equal(options.path, "/");
    assert.equal(options.secure, false);
  });

  it("sets secure in production", () => {
    assert.equal(
      environmentCookieOptions({ NODE_ENV: "production" }).secure,
      true,
    );
  });
});
