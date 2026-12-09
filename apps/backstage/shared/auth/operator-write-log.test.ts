import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { buildOperatorWriteLogEntry } from "@/shared/auth/operator-write-log";

describe("buildOperatorWriteLogEntry", () => {
  it("records Entra operator fields and action metadata", () => {
    const entry = buildOperatorWriteLogEntry(
      "DEV",
      {
        action: "update-customer-settings",
        employerId: 10,
        detail: { category: "Leave" },
      },
      {
        oid: "oid-1",
        name: "Ada Lovelace",
        email: "ada@example.com",
      },
    );

    assert.equal(entry.kind, "backstage.operator-write");
    assert.equal(entry.environment, "DEV");
    assert.equal(entry.action, "update-customer-settings");
    assert.equal(entry.employerId, 10);
    assert.deepEqual(entry.detail, { category: "Leave" });
    assert.deepEqual(entry.operator, {
      oid: "oid-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
    });
    assert.ok(Date.parse(entry.at));
  });

  it("allows a null operator when auth is unavailable", () => {
    const entry = buildOperatorWriteLogEntry(
      "DEV",
      { action: "unlock-login" },
      null,
    );
    assert.equal(entry.employerId, null);
    assert.deepEqual(entry.operator, {
      oid: null,
      name: null,
      email: null,
    });
  });
});
