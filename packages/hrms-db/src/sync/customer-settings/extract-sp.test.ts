import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  extractSpCatalog,
  resolveParamColumn,
  stripCommentsAndStrings,
} from "./extract-sp.ts";

const TABLES = ["TCustomerSettings", "TTNEEmployerConfiguration"] as const;

const FIXTURE = `
IF EXISTS(SELECT 1 FROM SYS.PROCEDURES WHERE NAME='USP_Fixture')
BEGIN
DROP PROCEDURE USP_Fixture;
END
GO
/* Usage: EXEC USP_Fixture */
CREATE PROCEDURE [dbo].[USP_Fixture]
    @CustomerId VARCHAR(25),
    @ShowChatModule BIT = NULL,
    @IsOpeningBalanceAdjustmentEnabled BIT = NULL,
    @RetirementAlertBeforeDays INT = NULL,
    @RequestPurposeMandatory BIT = NULL,
    @RatingTypeId INT = NULL
AS
BEGIN
    DECLARE @EffAlertWindow INT;
    SELECT @EffAlertWindow = COALESCE(@RetirementAlertBeforeDays, RetirementAlertBeforeDays)
    FROM dbo.TCustomerSettings WHERE CustomerId = @CustomerId;

    UPDATE dbo.TCustomerSettings SET
        ShowChatModule = COALESCE(@ShowChatModule, ShowChatModule), -- note, with comma
        IsOpeningBalanceAdjustmentEnabled = @IsOpeningBalanceAdjustmentEnabled
        ,RetirementAlertBeforeDays = @EffAlertWindow
        ,BusinessUnit = COALESCE(CASE WHEN @ShowChatModule = '' THEN 'x, y' ELSE NULL END, BusinessUnit)
    WHERE CustomerId = @CustomerId;

    UPDATE CS SET
        RatingTypeId = CASE WHEN ISNULL(ED.ParentEmployerId, 0) = 0 THEN @RatingTypeId ELSE CS.RatingTypeId END
    FROM dbo.TCustomerSettings CS
    LEFT JOIN dbo.TEmployerDetails ED ON ED.EmployerId = CS.EmployerId
    WHERE CS.CustomerId = @CustomerId;

    UPDATE TTNEEmployerConfiguration SET
        RequestPurposeMandatory = COALESCE(@RequestPurposeMandatory, RequestPurposeMandatory)
    WHERE EmployerID = (SELECT EmployerId FROM TCustomerSettings WHERE CustomerId = @CustomerId);

    IF @ShowChatModule = 1
    BEGIN
        INSERT INTO dbo.TAudit (CustomerId) VALUES (@CustomerId);
        INSERT INTO @Days (DayValue) VALUES (1);
        EXEC USP_SaveHistory @ID = 1;
    END
END
GO
`;

describe("stripCommentsAndStrings", () => {
  it("drops comments and empties strings", () => {
    assert.equal(
      stripCommentsAndStrings("a -- UPDATE x\nb /* INSERT */ 'it''s UPDATE'"),
      "a \nb   ''",
    );
  });
});

describe("extractSpCatalog", () => {
  const sp = extractSpCatalog(FIXTURE, TABLES);

  it("reads the procedure name and declared parameters", () => {
    assert.equal(sp.name, "USP_Fixture");
    assert.deepEqual(sp.params, [
      "CustomerId",
      "ShowChatModule",
      "IsOpeningBalanceAdjustmentEnabled",
      "RetirementAlertBeforeDays",
      "RequestPurposeMandatory",
      "RatingTypeId",
    ]);
  });

  it("maps COALESCE, plain, local-variable, aliased, and second-table assignments", () => {
    assert.deepEqual(resolveParamColumn(sp, "ShowChatModule"), {
      status: "resolved",
      table: "TCustomerSettings",
      column: "ShowChatModule",
    });
    assert.deepEqual(
      resolveParamColumn(sp, "isopeningbalanceadjustmentenabled"),
      {
        status: "resolved",
        table: "TCustomerSettings",
        column: "IsOpeningBalanceAdjustmentEnabled",
      },
    );
    assert.deepEqual(resolveParamColumn(sp, "RetirementAlertBeforeDays"), {
      status: "resolved",
      table: "TCustomerSettings",
      column: "RetirementAlertBeforeDays",
    });
    assert.deepEqual(resolveParamColumn(sp, "RatingTypeId"), {
      status: "resolved",
      table: "TCustomerSettings",
      column: "RatingTypeId",
    });
    assert.deepEqual(resolveParamColumn(sp, "RequestPurposeMandatory"), {
      status: "resolved",
      table: "TTNEEmployerConfiguration",
      column: "RequestPurposeMandatory",
    });
    assert.deepEqual(resolveParamColumn(sp, "CustomerId"), {
      status: "unmapped",
    });
  });

  it("reports writes outside the settings tables as side effects", () => {
    assert.deepEqual(
      sp.sideEffects.map((effect) => [effect.kind, effect.target]),
      [
        ["UPDATE", "TCustomerSettings"],
        ["INSERT", "TAudit"],
        ["EXEC", "USP_SaveHistory"],
      ],
    );
    const audit = sp.sideEffects.find((effect) => effect.target === "TAudit");
    assert.equal(audit?.context, "IF @ShowChatModule = 1");
    assert.deepEqual(audit?.params, ["ShowChatModule"]);
  });

  it("records the columns a repeated settings-table UPDATE rewrites", () => {
    const repeat = sp.sideEffects.find(
      (effect) => effect.target === "TCustomerSettings",
    );
    assert.deepEqual(repeat?.columns, ["RatingTypeId"]);
    assert.deepEqual(repeat?.params, []);
  });

  it("throws when there is no CREATE PROCEDURE", () => {
    assert.throws(
      () => extractSpCatalog("SELECT 1", TABLES),
      /CREATE PROCEDURE/,
    );
  });
});
