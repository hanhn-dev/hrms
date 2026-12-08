import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { describe, it } from "vitest";
import { decodeText, resolveSourceRoots } from "./sources.ts";

describe("decodeText", () => {
  it("decodes UTF-16 LE and BE with a BOM, and strips a UTF-8 BOM", () => {
    const le = Buffer.concat([
      Buffer.from([0xff, 0xfe]),
      Buffer.from("CREATE", "utf16le"),
    ]);
    assert.equal(decodeText(le), "CREATE");
    const beBody = Buffer.from("GO", "utf16le");
    beBody.swap16();
    assert.equal(
      decodeText(Buffer.concat([Buffer.from([0xfe, 0xff]), beBody])),
      "GO",
    );
    assert.equal(decodeText(Buffer.from("\uFEFFSELECT", "utf8")), "SELECT");
    assert.equal(decodeText(Buffer.alloc(0)), "");
  });
});

describe("resolveSourceRoots", () => {
  it("prefers flags, then environment, then defaults", () => {
    assert.deepEqual(
      resolveSourceRoots({ source: "a" }, { HRMS_DB_ROOT: "b" }),
      {
        sourceRoot: "a",
        dbRoot: "b",
      },
    );
    assert.equal(resolveSourceRoots({}, {}).dbRoot, "d:\\TDG HRMS DB");
  });
});
