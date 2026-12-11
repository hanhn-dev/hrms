import {
  DIAGNOSTIC_EVIDENCE_CAP,
  DIAGNOSTIC_FINDING_CAP,
  type Finding,
  type FindingEvidence,
  type FindingLink,
  type FindingSeverity,
} from "./types";

export function capEvidence(
  rows: FindingEvidence[],
  limit = DIAGNOSTIC_EVIDENCE_CAP,
): FindingEvidence[] {
  return rows.slice(0, limit);
}

export function capFindings(
  rows: Finding[],
  limit = DIAGNOSTIC_FINDING_CAP,
): Finding[] {
  return rows.slice(0, limit);
}

export function finding(input: {
  packId: string;
  checkId: string;
  feature: string;
  severity: FindingSeverity;
  title: string;
  summary: string;
  evidence?: FindingEvidence[];
  links?: FindingLink[];
  copyText?: string;
  suffix?: string;
}): Finding {
  const suffix = input.suffix ? `:${input.suffix}` : "";
  return {
    id: `${input.packId}:${input.checkId}${suffix}`,
    packId: input.packId,
    checkId: input.checkId,
    feature: input.feature,
    severity: input.severity,
    title: input.title,
    summary: input.summary,
    evidence: capEvidence(input.evidence ?? []),
    links: input.links ?? [],
    copyText: input.copyText,
  };
}

const SEVERITY_RANK: Record<FindingSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
  ok: 3,
};

export function sortFindings(rows: Finding[]): Finding[] {
  return [...rows].sort((left, right) => {
    const rank = SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity];
    if (rank !== 0) {
      return rank;
    }
    return left.title.localeCompare(right.title);
  });
}

export function employerHref(employerId: number, path: string): string {
  return `/employers/${employerId}${path}`;
}
