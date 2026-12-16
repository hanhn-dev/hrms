import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { dedupeErrorHits, searchErrorCatalog } from "./catalog-search.ts";
import type { ErrorCatalog, ErrorTraceHit } from "./types.ts";

const catalog: ErrorCatalog = {
  generatedAt: "2026-03-15T00:00:00.000Z",
  sourceRoot: "D:/source",
  dbRoot: "D:/db",
  entryCount: 3,
  entries: [
    {
      id: "a",
      message: "Employee ID is required.",
      path: "Handlers/Update.js",
      line: 10,
      layer: "api",
      sourceRoot: "source",
      functionName: "updateEmployee",
      snippet: 'message: "Employee ID is required."',
      conditionSummary: "validation",
      conditionExcerpt: "if (!id)",
      featureHint: null,
      procedureName: null,
      tables: [],
    },
    {
      id: "b",
      message: "Couldn't process the update.",
      path: "Features/Employee/MyDetails/Utils/ProcessMyDetailsUpdate.js",
      line: 559,
      layer: "api",
      sourceRoot: "source",
      functionName: "processMyDetailsUpdate",
      snippet: 'new Error("Couldn\'t process the update.")',
      conditionSummary: "unknown",
      conditionExcerpt: "",
      featureHint: "my-details",
      procedureName: null,
      tables: [],
    },
    {
      id: "c",
      message: "Gift card points exceed the supported range.",
      path: "STOREPROCEDURE/SP_ProcessRedemption.sql",
      line: 82,
      layer: "database",
      sourceRoot: "db",
      functionName: "SP_ProcessRedemption",
      snippet: "ErrorMessage = N'Gift card points exceed the supported range.'",
      conditionSummary: "",
      conditionExcerpt: "",
      featureHint: null,
      procedureName: "SP_ProcessRedemption",
      tables: [],
    },
  ],
};

describe("searchErrorCatalog", () => {
  it("ranks exact message matches first", () => {
    const hits = searchErrorCatalog(catalog, "Employee ID is required.");
    assert.equal(hits[0]?.id, "a");
    assert.equal(hits[0]?.source, "catalog");
    assert.ok((hits[0]?.score ?? 0) >= 1000);
  });

  it("finds apostrophe messages by content, not by Process* filenames", () => {
    const hits = searchErrorCatalog(catalog, "Couldn't process the update.");
    assert.equal(hits.length, 1);
    assert.equal(hits[0]?.id, "b");
    assert.equal(hits[0]?.path.includes("ProcessMyDetailsUpdate.js"), true);
  });

  it("does not return path-only hits for common words like process/the", () => {
    const hits = searchErrorCatalog(catalog, "the process");
    assert.ok(hits.every((hit) => hit.id !== "c" || hit.message.toLowerCase().includes("process")));
    // SP_ProcessRedemption must not win solely because the path contains Process
    assert.ok(!hits.some((hit) => hit.id === "c" && !hit.message.toLowerCase().includes("process")));
  });

  it("matches substrings in the message and ignores short queries", () => {
    assert.equal(searchErrorCatalog(catalog, "process the update").length, 1);
    assert.deepEqual(searchErrorCatalog(catalog, "a"), []);
  });

  it("exact match returns only identical messages", () => {
    const loose = searchErrorCatalog(catalog, "Couldn't process the update");
    assert.ok(loose.length >= 1);

    const exact = searchErrorCatalog(catalog, "Couldn't process the update.", {
      exactMatch: true,
    });
    assert.equal(exact.length, 1);
    assert.equal(exact[0]?.id, "b");

    const noExact = searchErrorCatalog(catalog, "Couldn't process the update", {
      exactMatch: true,
    });
    assert.equal(noExact.length, 0);
  });
});

describe("dedupeErrorHits", () => {
  it("keeps the first path/line/message", () => {
    const hits: ErrorTraceHit[] = [
      { ...catalog.entries[0]!, source: "catalog", score: 10 },
      { ...catalog.entries[0]!, source: "local", score: 5 },
      { ...catalog.entries[1]!, source: "local", score: 3 },
    ];
    const deduped = dedupeErrorHits(hits);
    assert.equal(deduped.length, 2);
    assert.equal(deduped[0]?.source, "catalog");
  });
});
