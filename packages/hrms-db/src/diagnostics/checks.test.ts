import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { analyzeAccessGrants } from "./packs/access.ts";
import { analyzeFields } from "./packs/fields.ts";
import { analyzeLeaveBalances } from "./packs/leave.ts";
import { analyzeLoginState } from "./packs/login.ts";
import { analyzeMenuHealth } from "./packs/menu.ts";
import { analyzeLookupOrphans, analyzePendingVsLive } from "./packs/my-details.ts";
import { analyzeRecentErrors } from "./packs/primitives/recent-errors.ts";
import { analyzeSubject } from "./packs/primitives/subject.ts";
import {
  analyzeEnvCompareHandoff,
  analyzeSelectStarter,
  analyzeValueSearchHandoff,
} from "./packs/primitives/handoffs.ts";
import { analyzeSettings } from "./packs/settings.ts";
import { analyzeUploads } from "./packs/uploads.ts";
import { analyzeChangeRequests } from "./packs/workflows.ts";
import type { ResolvedEmployee } from "../shared/employee/resolve.ts";

const employee: ResolvedEmployee = {
  employeeId: 44,
  employmentNumber: "E100",
  employerId: 12,
  employerName: "Acme",
  fullName: "Ada Lovelace",
  workEmail: "ada@example.com",
  isActive: "Y",
  userId: 9,
  userEmployeeMappingCount: 1,
  roleId: 3,
  roleName: "Employee",
  roleType: "E",
};

describe("primitive checks", () => {
  it("flags a missing employee", () => {
    const findings = analyzeSubject({
      employerId: 12,
      employmentNumber: "MISSING",
      employee: null,
      employeeMissing: true,
    });
    assert.equal(findings[0]?.severity, "critical");
  });

  it("summarizes recent errors", () => {
    const findings = analyzeRecentErrors({
      employerId: 12,
      employmentNumber: "E100",
      exceptionCount: 2,
      sqlErrorCount: 0,
      activityCount: 4,
      exceptionSamples: [{ label: "Exception 1", value: "timeout" }],
      sqlErrorSamples: [],
    });
    assert.equal(findings[0]?.severity, "warning");
    assert.equal(findings[0]?.feature, "primitives");
  });

  it("builds a value-search handoff", () => {
    const findings = analyzeValueSearchHandoff({
      employerId: 12,
      employmentNumber: "E100",
      employeeId: 44,
    });
    assert.match(findings[0]?.links[0]?.href ?? "", /tab=value/);
    assert.match(findings[0]?.links[0]?.href ?? "", /E100/);
  });

  it("builds an env-compare handoff and SELECT starter", () => {
    const compare = analyzeEnvCompareHandoff({
      employerId: 12,
      employmentNumber: "E100",
      employeeId: 44,
    });
    const starter = analyzeSelectStarter({
      employerId: 12,
      employmentNumber: "E100",
      employeeId: 44,
    });
    assert.match(compare[0]?.copyText ?? "", /Employerid = 12/);
    assert.match(starter[0]?.copyText ?? "", /EmploymentNumber/);
    assert.equal(starter[0]?.links[0]?.href, "/dbs");
  });
});

describe("v1 pack checks", () => {
  it("summarizes access grants", () => {
    const findings = analyzeAccessGrants({
      employerId: 12,
      employmentNumber: "E100",
      userId: 9,
      roleName: "Employee",
      visibleMenus: 0,
      visibleTabs: 0,
      tabMasterRows: 4,
      tabMasterCause: "ok",
      hiddenMenuNames: ["Leave"],
    });
    assert.ok(findings.some((row) => row.title === "No menus would show"));
  });

  it("flags a locked login", () => {
    const findings = analyzeLoginState({
      employerId: 12,
      employmentNumber: "E100",
      userId: 9,
      userIsActive: "Y",
      isUserIdLocked: "Y",
      invalidLoginAttemptCount: 5,
      failedAttemptsPolicy: 5,
      isForceToChangePassword: "N",
      failedAttemptReasons: ["bad password"],
    });
    assert.ok(findings.some((row) => row.title === "Account is locked"));
  });

  it("flags aged change requests and missing approvers", () => {
    const findings = analyzeChangeRequests({
      employerId: 12,
      employmentNumber: "E100",
      now: new Date("2026-12-11T00:00:00.000Z"),
      rows: [
        {
          changeRequestId: 77,
          status: "pending",
          requestedDate: "2026-11-01T00:00:00.000Z",
          employmentNumber: "E100",
          employeeName: "Ada Lovelace",
          workflowName: "My Details",
          approverCount: 0,
        },
      ],
    });
    assert.ok(findings.some((row) => row.title === "Aged change requests"));
    assert.ok(
      findings.some((row) => row.title === "Pending requests with no approvers"),
    );
  });

  it("flags stuck uploads and staging orphans", () => {
    const findings = analyzeUploads({
      employerId: 12,
      rows: [
        {
          uploadId: 5,
          status: "Validated",
          type: "creation",
          stuck: true,
          expired: false,
          invalid: 2,
          unprocessed: 3,
          errorMessage: null,
        },
      ],
      orphanCounts: [{ uploadId: 5, orphanCount: 2 }],
    });
    assert.ok(findings.some((row) => row.title === "Stuck upload jobs"));
    assert.ok(findings.some((row) => row.title === "Creation staging orphans"));
  });

  it("flags negative leave balances", () => {
    const findings = analyzeLeaveBalances({
      employerId: 12,
      employmentNumber: "E100",
      rows: [{ leaveType: "AL", leaveName: "Annual", balanceDays: -1 }],
    });
    assert.equal(findings[0]?.title, "Negative leave balances");
  });

  it("flags malformed field validation rules", () => {
    const findings = analyzeFields({
      employerId: 12,
      sectionCount: 3,
      fieldCount: 10,
      invalidRules: [
        { fieldName: "Bank", section: "Bank Details", error: "malformed" },
      ],
    });
    assert.ok(
      findings.some((row) => row.title === "Malformed field validation rules"),
    );
  });

  it("flags disabled login methods in settings", () => {
    const findings = analyzeSettings({
      employerId: 12,
      values: {
        IsEmailLoginEnabled: false,
        IsOffice365LoginEnabled: false,
        IsExternalLogin: false,
      },
      missingColumns: [],
      failedAttempts: 5,
    });
    assert.ok(findings.some((row) => row.title === "No login method is enabled"));
  });

  it("flags unhealthy menu XML", () => {
    const findings = analyzeMenuHealth({
      employerId: 12,
      health: "blank",
      inherited: false,
      source: "employer",
      xmlBytes: 0,
      inXmlMissingFromHierarchy: [],
      inHierarchyMissingFromXml: [],
    });
    assert.equal(findings[0]?.severity, "critical");
  });

  it("flags pending My Details rows and lookup orphans", () => {
    const pending = analyzePendingVsLive({
      employerId: 12,
      employmentNumber: "E100",
      pending: [
        {
          sectionId: 7,
          sectionName: "Bank Details",
          pendingCount: 2,
          liveCount: 1,
        },
      ],
    });
    const orphans = analyzeLookupOrphans({
      employerId: 12,
      employmentNumber: "E100",
      orphans: [
        {
          sectionId: 2,
          sectionName: "Skill Details",
          field: "Skill",
          id: 99,
          lookupKey: "skill",
        },
      ],
    });
    assert.equal(pending[0]?.title, "Pending My Details changes");
    assert.equal(orphans[0]?.title, "Lookup orphans on My Details records");
  });

  it("resolves a healthy subject", () => {
    const findings = analyzeSubject({
      employerId: 12,
      employmentNumber: "E100",
      employee,
      employeeMissing: false,
    });
    assert.equal(findings[0]?.title, "Subject resolved");
  });
});
