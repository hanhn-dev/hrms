import { getEmployeeLoginInfo } from "../../employee/login";
import { finding } from "../findings";
import { employeeInactive, flagOff, flagOn, textOf } from "../flags";
import type { DiagnosticPack, Finding } from "../types";
import { DIAGNOSTIC_EVIDENCE_CAP } from "../types";

export function analyzeLoginState(input: {
  employerId: number;
  employmentNumber: string;
  userId: number | null;
  userIsActive: unknown;
  isUserIdLocked: unknown;
  invalidLoginAttemptCount: number | null;
  failedAttemptsPolicy: number | null;
  isForceToChangePassword: unknown;
  failedAttemptReasons: string[];
}): Finding[] {
  const href = `/employers/${input.employerId}/employees/${encodeURIComponent(input.employmentNumber)}/login`;
  const findings: Finding[] = [];

  if (input.userId == null) {
    findings.push(
      finding({
        packId: "login",
        checkId: "account-state",
        feature: "login",
        severity: "critical",
        title: "No login account",
        summary: "This employee has no mapped TUsers row.",
        links: [{ label: "Login", href }],
      }),
    );
    return findings;
  }

  if (flagOn(input.isUserIdLocked)) {
    findings.push(
      finding({
        packId: "login",
        checkId: "account-state",
        feature: "login",
        severity: "critical",
        title: "Account is locked",
        summary: "IsUserIDLocked is set. Unlock is a gated write on the Login screen.",
        suffix: "locked",
        evidence: [
          {
            label: "Invalid attempts",
            value: String(input.invalidLoginAttemptCount ?? 0),
          },
          {
            label: "Lockout threshold",
            value:
              input.failedAttemptsPolicy == null
                ? "—"
                : String(input.failedAttemptsPolicy),
          },
        ],
        links: [{ label: "Login", href }],
      }),
    );
  }

  const attempts = input.invalidLoginAttemptCount ?? 0;
  const policy = input.failedAttemptsPolicy;
  if (attempts > 0) {
    findings.push(
      finding({
        packId: "login",
        checkId: "account-state",
        feature: "login",
        severity: policy != null && attempts >= policy ? "critical" : "warning",
        title: "Failed login attempts",
        summary: `${attempts} invalid attempts recorded${
          policy == null ? "" : ` against a threshold of ${policy}`
        }.`,
        suffix: "attempts",
        evidence: [
          { label: "Invalid attempts", value: String(attempts) },
          ...input.failedAttemptReasons
            .slice(0, DIAGNOSTIC_EVIDENCE_CAP)
            .map((reason, index) => ({
              label: `Attempt ${index + 1}`,
              value: reason,
            })),
        ],
        links: [{ label: "Login", href }],
      }),
    );
  }

  if (employeeInactive(input.userIsActive) || flagOff(input.userIsActive)) {
    findings.push(
      finding({
        packId: "login",
        checkId: "account-state",
        feature: "login",
        severity: "warning",
        title: "Login user is inactive",
        summary: `User IsActive is ${textOf(input.userIsActive) || "empty"}.`,
        suffix: "inactive",
        links: [{ label: "Login", href }],
      }),
    );
  }

  if (flagOn(input.isForceToChangePassword)) {
    findings.push(
      finding({
        packId: "login",
        checkId: "account-state",
        feature: "login",
        severity: "info",
        title: "Password change is forced",
        summary: "IsForceToChangePassword is set.",
        suffix: "force-password",
        links: [{ label: "Login", href }],
      }),
    );
  }

  if (findings.length === 0) {
    findings.push(
      finding({
        packId: "login",
        checkId: "account-state",
        feature: "login",
        severity: "ok",
        title: "Login account looks usable",
        summary: "The account is unlocked, active, and has no failed-attempt count.",
        links: [{ label: "Login", href }],
      }),
    );
  }

  return findings;
}

export const loginPack: DiagnosticPack = {
  id: "login",
  feature: "login",
  scopes: ["employee"],
  checks: [
    {
      id: "account-state",
      title: "Locked account and failed attempts",
      async run(ctx) {
        if (!ctx.employee || !ctx.employmentNumber) {
          return [];
        }
        const { login, attempts } = await getEmployeeLoginInfo(
          ctx.db,
          ctx.employerId,
          ctx.employmentNumber,
        );
        return analyzeLoginState({
          employerId: ctx.employerId,
          employmentNumber: ctx.employmentNumber,
          userId: login?.userId ?? ctx.employee.userId,
          userIsActive: login?.userIsActive ?? null,
          isUserIdLocked: login?.isUserIdLocked ?? null,
          invalidLoginAttemptCount: login?.invalidLoginAttemptCount ?? null,
          failedAttemptsPolicy: login?.failedAttemptsPolicy ?? null,
          isForceToChangePassword: login?.isForceToChangePassword ?? null,
          failedAttemptReasons: attempts.map(
            (attempt) => attempt.reason ?? attempt.deviceId ?? "failed login",
          ),
        });
      },
    },
  ],
};
