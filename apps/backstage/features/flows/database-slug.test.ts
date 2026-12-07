import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { databaseSlug } from "./database-slug";

describe("databaseSlug", () => {
  it("maps an HRMS database folder to the docs slug", () => {
    assert.equal(databaseSlug("HRMS"), "hrms");
    assert.equal(databaseSlug("HRMS_TRAVELNEXPENSE"), "hrms-travelnexpense");
  });

  it("lower-cases a folder it does not know", () => {
    assert.equal(databaseSlug(" HRMS-NEW "), "hrms-new");
    assert.equal(databaseSlug(""), "");
  });
});
