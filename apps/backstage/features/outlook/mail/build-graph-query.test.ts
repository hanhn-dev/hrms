import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  buildMailDetailQuery,
  buildMailListQuery,
  buildMailSearchKql,
  escapeSearchTerm,
  validateMailSearchCriteria,
} from "./build-graph-query.ts";

describe("escapeSearchTerm", () => {
  it("escapes quotes and backslashes", () => {
    assert.equal(escapeSearchTerm('say "hi"'), 'say \\"hi\\"');
    assert.equal(escapeSearchTerm("a\\b"), "a\\\\b");
  });
});

describe("buildMailSearchKql", () => {
  it("returns null when nothing useful is set", () => {
    assert.equal(buildMailSearchKql({ q: "" }), null);
    assert.equal(buildMailSearchKql({ q: "a" }), null);
  });

  it("builds free text and optional KQL parts", () => {
    assert.equal(buildMailSearchKql({ q: "invoice" }), "invoice");
    assert.equal(
      buildMailSearchKql({
        q: "invoice",
        from: "boss@co.com",
        receivedFrom: "2024-01-01",
        receivedTo: "2024-06-01",
        hasAttachments: "yes",
      }),
      "invoice from:boss@co.com received:2024-01-01..2024-06-01 hasAttachments:true",
    );
    assert.equal(
      buildMailSearchKql({
        q: "",
        from: "ada",
        hasAttachments: "no",
      }),
      "from:ada hasAttachments:false",
    );
  });
});

describe("validateMailSearchCriteria", () => {
  it("rejects empty searches", () => {
    assert.match(validateMailSearchCriteria({ q: "x" }) ?? "", /at least 2/);
    assert.equal(validateMailSearchCriteria({ q: "ok" }), null);
  });
});

describe("buildMailListQuery", () => {
  it("targets inbox by default and wraps $search", () => {
    const built = buildMailListQuery({ q: "pizza" });
    assert.equal(built.path, "/me/mailFolders/inbox/messages");
    assert.equal(built.searchParams.get("$search"), '"pizza"');
    assert.equal(built.searchParams.get("$top"), "25");
    assert.ok(built.searchParams.get("$select")?.includes("bodyPreview"));
  });

  it("targets all mail when folder is all", () => {
    const built = buildMailListQuery({ q: "pizza", folder: "all" });
    assert.equal(built.path, "/me/messages");
  });

  it("throws when criteria are empty", () => {
    assert.throws(() => buildMailListQuery({ q: "" }), /at least 2/);
  });
});

describe("buildMailDetailQuery", () => {
  it("encodes the message id and selects body fields", () => {
    const built = buildMailDetailQuery("AAMkAGI=");
    assert.equal(built.path, "/me/messages/AAMkAGI%3D");
    assert.ok(built.searchParams.get("$select")?.includes("body"));
  });

  it("rejects a blank id", () => {
    assert.throws(() => buildMailDetailQuery("  "), /required/);
  });
});
