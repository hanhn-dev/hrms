import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { procedureDocHref } from "./procedure-links.ts";

describe("procedureDocHref", () => {
  const docs = [
    { database: "hrms", objectName: "SP_SEP_DeActivateEmployee" },
    { database: "hrms-travelnexpense", objectName: "SP_TNE_GetMyTravelRequests" },
  ];

  it("links a procedure to its database page", () => {
    assert.equal(
      procedureDocHref("SP_TNE_GetMyTravelRequests", "hrms-travelnexpense", docs),
      "/docs/database/hrms-travelnexpense/SP_TNE_GetMyTravelRequests",
    );
    assert.equal(
      procedureDocHref("sp_sep_deactivateemployee", null, docs),
      "/docs/database/hrms/SP_SEP_DeActivateEmployee",
    );
  });

  it("returns null when the procedure has no page", () => {
    assert.equal(procedureDocHref("SP_Missing", "hrms", docs), null);
    assert.equal(procedureDocHref("", null, docs), null);
  });
});
