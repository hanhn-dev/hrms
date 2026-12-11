import { entityHref, type EntityRef } from "@/shared/entity-link";

export function employeeAreaHref(
  employerId: number,
  employmentNumber: string,
  area: string,
): string | null {
  const number = employmentNumber.trim();
  if (number === "" || !Number.isInteger(employerId) || employerId < 0) {
    return null;
  }
  const base = `/employers/${employerId}/employees/${encodeURIComponent(number)}`;
  if (area === "profile" || area === "") {
    return base;
  }
  return `${base}/${area}`;
}

export function employeeSectionHref(
  employerId: number,
  employmentNumber: string,
  sectionId: number,
): string | null {
  return entityHref(employerId, {
    kind: "employeeSection",
    employmentNumber,
    sectionId,
  });
}

export function consoleEntityHref(employerId: number, ref: EntityRef): string | null {
  if (!Number.isInteger(employerId) || employerId < 0) {
    return null;
  }
  return entityHref(employerId, ref);
}

export function employerHref(employerId: number): string | null {
  if (!Number.isInteger(employerId) || employerId < 0) {
    return null;
  }
  return `/employers/${employerId}`;
}

export function employerScreenHref(employerId: number, suffix: string): string | null {
  const base = employerHref(employerId);
  if (base == null) {
    return null;
  }
  return `${base}${suffix}`;
}
