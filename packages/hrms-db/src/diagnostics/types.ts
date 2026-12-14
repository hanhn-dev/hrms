import type { HrmsDb } from "../shared/client";
import type { ResolvedEmployee } from "../shared/employee";

export const DIAGNOSTIC_SCOPES = ["employer", "employee"] as const;
export type DiagnosticScope = (typeof DIAGNOSTIC_SCOPES)[number];

export const FINDING_SEVERITIES = ["critical", "warning", "info", "ok"] as const;
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

export const DIAGNOSTIC_FEATURES = [
  { id: "all", label: "All" },
  { id: "access", label: "Access" },
  { id: "login", label: "Login" },
  { id: "workflows", label: "Workflows" },
  { id: "uploads", label: "Uploads" },
  { id: "leave", label: "Leave" },
  { id: "fields", label: "Fields" },
  { id: "settings", label: "Settings" },
  { id: "menu", label: "Menu" },
  { id: "my-details", label: "My Details" },
  { id: "separation", label: "Separation" },
] as const;

export type DiagnosticFeatureId = (typeof DIAGNOSTIC_FEATURES)[number]["id"];

export type FindingLink = {
  label: string;
  href: string;
};

export type FindingEvidence = {
  label: string;
  value: string;
};

export type Finding = {
  id: string;
  packId: string;
  checkId: string;
  feature: string;
  severity: FindingSeverity;
  title: string;
  summary: string;
  evidence: FindingEvidence[];
  links: FindingLink[];
  copyText?: string;
};

export type DiagnosticContext = {
  db: HrmsDb;
  employerId: number;
  employmentNumber: string | null;
  employee: ResolvedEmployee | null;
  employeeMissing: boolean;
  windowFrom: Date;
  windowTo: Date;
  now: Date;
};

export type DiagnosticCheck = {
  id: string;
  title: string;
  run: (ctx: DiagnosticContext) => Promise<Finding[]>;
};

export type DiagnosticPack = {
  id: string;
  feature: string;
  scopes: DiagnosticScope[];
  alwaysOn?: boolean;
  checks: DiagnosticCheck[];
};

export type DiagnosticRunInput = {
  db: HrmsDb;
  employerId: number;
  employmentNumber?: string | null;
  feature?: string | null;
  now?: Date;
};

export type DiagnosticRunResult = {
  employerId: number;
  employmentNumber: string | null;
  feature: string;
  scope: DiagnosticScope;
  packIds: string[];
  findings: Finding[];
};

export const DIAGNOSTIC_EVIDENCE_CAP = 10;
export const DIAGNOSTIC_FINDING_CAP = 20;
export const DIAGNOSTIC_WINDOW_MS = 24 * 60 * 60 * 1000;
export const CHANGE_REQUEST_AGE_MS = 7 * 24 * 60 * 60 * 1000;
