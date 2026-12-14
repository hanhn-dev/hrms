import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  assertFeatureTableName,
  displayFeatureCell,
  employeeColumnOf,
  featureFilterPlan,
  isEmployerColumn,
  isSecretColumn,
  mayContainEncrypted,
  orderColumnOf,
  statusColumnOf,
} from "./columns.ts";

describe("feature desk columns", () => {
  it("accepts a simple table name and rejects an unsafe one", () => {
    assert.equal(assertFeatureTableName("TResignationDetails"), "TResignationDetails");
    assert.throws(() => assertFeatureTableName("TEmployee]; DROP TABLE TEmployee;--"));
    assert.throws(() => assertFeatureTableName(""));
  });

  it("selects employer, employee, and status columns", () => {
    assert.equal(isEmployerColumn("Employerid"), true);
    assert.equal(isEmployerColumn("EmployerName"), false);
    assert.equal(employeeColumnOf(["TransId", "EmployeeID", "Status"]), "EmployeeID");
    assert.equal(employeeColumnOf(["empid", "EmployerId"]), "empid");
    assert.equal(employeeColumnOf(["TransId"]), null);
    assert.equal(statusColumnOf(["ApproveStatus", "Status"]), "ApproveStatus");
    assert.equal(statusColumnOf(["RequestStatus"]), "RequestStatus");
    assert.equal(statusColumnOf(["Name"]), null);
  });

  it("plans employer and employee filters", () => {
    assert.deepEqual(featureFilterPlan(["TransId", "EmployerId", "EmployeeId", "ApproveStatus"]), {
      employerColumn: "EmployerId",
      employeeColumn: "EmployeeId",
      statusColumn: "ApproveStatus",
      sharedMaster: false,
    });
    assert.equal(featureFilterPlan(["Code", "Name"]).sharedMaster, true);
    assert.equal(featureFilterPlan(["EmployeeId", "Status"]).employerColumn, null);
  });

  it("hides secret columns and notes encrypted values", () => {
    assert.equal(isSecretColumn("Password"), true);
    assert.equal(isSecretColumn("PasswordHash"), true);
    assert.equal(isSecretColumn("EmployeeId"), false);
    assert.equal(
      mayContainEncrypted([{ name: "AccountNo", typeName: "nvarchar" }]),
      true,
    );
    assert.equal(
      mayContainEncrypted([{ name: "Photo", typeName: "varbinary" }]),
      true,
    );
    assert.equal(
      mayContainEncrypted([{ name: "Status", typeName: "varchar" }]),
      false,
    );
  });

  it("orders by identity, then primary key, then the first column", () => {
    assert.equal(
      orderColumnOf([
        { name: "Name", identity: false, primaryKey: false },
        { name: "TransId", identity: true, primaryKey: true },
      ]),
      "TransId",
    );
    assert.equal(
      orderColumnOf([
        { name: "Code", identity: false, primaryKey: true },
        { name: "Name", identity: false, primaryKey: false },
      ]),
      "Code",
    );
    assert.equal(
      orderColumnOf([{ name: "Name", identity: false, primaryKey: false }]),
      "Name",
    );
    assert.equal(orderColumnOf([]), null);
  });

  it("truncates long cell values", () => {
    assert.equal(displayFeatureCell(null), null);
    assert.equal(displayFeatureCell("ok"), "ok");
    const long = "a".repeat(300);
    assert.equal(displayFeatureCell(long)?.toString().endsWith("…"), true);
    assert.equal(String(displayFeatureCell(long)).length, 241);
  });
});
