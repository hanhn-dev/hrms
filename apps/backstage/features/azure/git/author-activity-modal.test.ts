import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { appendBy, resolveCreatorId } from "./activity-page";

const roster = [
  { id: "mohd-id", displayName: "Mohd Danish" },
  { id: "hanh-id", displayName: "Hanh Nguyen" },
];

describe("resolveCreatorId", () => {
  it("resolves the exact display name", () => {
    assert.equal(resolveCreatorId(roster, "Mohd Danish"), "mohd-id");
  });

  it("resolves names ignoring case and surrounding whitespace", () => {
    assert.equal(resolveCreatorId(roster, "  mohd danish "), "mohd-id");
    assert.equal(resolveCreatorId(roster, "HANH NGUYEN"), "hanh-id");
  });

  it("returns null for an unknown author", () => {
    assert.equal(resolveCreatorId(roster, "Nobody Here"), null);
  });

  it("returns null when no author is selected", () => {
    assert.equal(resolveCreatorId(roster, null), null);
  });
});

describe("appendBy", () => {
  it("appends a page without duplicating activity", () => {
    assert.deepEqual(
      appendBy(
        [{ id: 1, value: "old" }],
        [{ id: 1, value: "new" }, { id: 2, value: "next" }],
        (item) => item.id,
      ),
      [{ id: 1, value: "new" }, { id: 2, value: "next" }],
    );
  });

  it("keeps same-id pull requests from different repositories", () => {
    assert.deepEqual(
      appendBy(
        [{ id: 12, repositoryId: "repo-a", title: "HRMS PR" }],
        [{ id: 12, repositoryId: "repo-b", title: "DB PR" }],
        (item) => `${item.repositoryId ?? ''}:${item.id}`,
      ),
      [
        { id: 12, repositoryId: "repo-a", title: "HRMS PR" },
        { id: 12, repositoryId: "repo-b", title: "DB PR" },
      ],
    );
  });
});
