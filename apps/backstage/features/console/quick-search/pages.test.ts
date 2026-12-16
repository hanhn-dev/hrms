import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { matchingAppPages } from "./pages.ts";

describe("matchingAppPages", () => {
  it("matches app pages by label and keywords", () => {
    const admin = ["Backstage.Admin"];
    assert.ok(matchingAppPages("wiki", admin).some((page) => page.href === "/wiki"));
    assert.ok(matchingAppPages("dbs", admin).some((page) => page.href === "/dbs"));
    assert.ok(
      matchingAppPages("data builder", admin).some(
        (page) => page.href === "/dbs" && page.label === "Data Builder Studio",
      ),
    );
    assert.ok(matchingAppPages("azure", admin).some((page) => page.href === "/azure"));
  });

  it("hides role-gated pages the caller cannot open", () => {
    assert.equal(
      matchingAppPages("azure", ["Backstage.Employers"]).some((page) => page.href === "/azure"),
      false,
    );
    assert.ok(
      matchingAppPages("wiki", ["Backstage.Employers"]).some((page) => page.href === "/wiki"),
    );
    assert.ok(
      matchingAppPages("employers", ["Backstage.Employers"]).some(
        (page) => page.href === "/employers",
      ),
    );
  });

  it("returns no pages for a short query", () => {
    assert.deepEqual(matchingAppPages("w", ["Backstage.Admin"]), []);
    assert.deepEqual(matchingAppPages("", ["Backstage.Admin"]), []);
  });
});
