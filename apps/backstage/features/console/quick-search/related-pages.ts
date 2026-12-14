import { fuzzyTextMatch } from "@/features/console/quick-search/fuzzy";

export type EmployeeRelatedPage = {
  area: string;
  label: string;
  keywords: readonly string[];
};

export const EMPLOYEE_RELATED_PAGES: readonly EmployeeRelatedPage[] = [
  { area: "profile", label: "Profile", keywords: ["profile"] },
  { area: "history", label: "History", keywords: ["history"] },
  { area: "change-requests", label: "Change requests", keywords: ["change request", "change requests", "changerequest"] },
  { area: "sections", label: "Sections", keywords: ["sections", "section"] },
  { area: "business-unit", label: "Business unit", keywords: ["business unit", "business-unit"] },
  { area: "login", label: "Login", keywords: ["login"] },
  { area: "access", label: "Access", keywords: ["access"] },
  { area: "leave", label: "Leave", keywords: ["leave"] },
  { area: "approvers", label: "Approvers", keywords: ["approvers", "approver"] },
  { area: "separation", label: "Separation", keywords: ["separation", "resignation", "termination"] },
];

export type EmployeeSectionName = {
  sectionId: number;
  sectionName: string;
  label: string;
};

export const EMPLOYEE_SECTION_NAMES: readonly EmployeeSectionName[] = [
  { sectionId: 1, sectionName: "Personal Details", label: "Personal Details" },
  { sectionId: 2, sectionName: "Skill Details", label: "Skill" },
  { sectionId: 3, sectionName: "Domain Details", label: "Domain Information" },
  { sectionId: 4, sectionName: "Passport Details", label: "Passport & Visa Details" },
  { sectionId: 6, sectionName: "Past Employment Details", label: "Past Employment" },
  { sectionId: 7, sectionName: "Bank Details", label: "Bank Details" },
  { sectionId: 8, sectionName: "Nomination Details", label: "Nomination Details" },
  { sectionId: 9, sectionName: "Education Details", label: "Education Details" },
  { sectionId: 10, sectionName: "Family Details", label: "Family Details" },
  { sectionId: 17, sectionName: "Nominee Details", label: "Nominee Details" },
  { sectionId: 11, sectionName: "Contact Details", label: "Contact Details" },
  { sectionId: 12, sectionName: "Emergency Contact Details", label: "Emergency Contacts" },
  { sectionId: 13, sectionName: "Certification Details", label: "Certifications" },
  { sectionId: 14, sectionName: "Current Employment Details", label: "Employment Details" },
];

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function queryNamesRelatedPage(query: string, page: EmployeeRelatedPage): boolean {
  const needle = normalize(query);
  if (needle.length < 2) {
    return false;
  }
  const label = page.label.toLowerCase();
  if (label.includes(needle) || needle.includes(label)) {
    return true;
  }
  if (fuzzyTextMatch(needle, label)) {
    return true;
  }
  return page.keywords.some(
    (keyword) =>
      keyword.includes(needle) || needle.includes(keyword) || fuzzyTextMatch(needle, keyword),
  );
}

export function matchingRelatedPages(query: string): EmployeeRelatedPage[] {
  return EMPLOYEE_RELATED_PAGES.filter((page) => queryNamesRelatedPage(query, page));
}

/**
 * Employee lookup text for Console search.
 * "00008 separation" looks up employment number 00008 so the named page can open.
 */
export function employeeLookupQuery(query: string): string {
  const trimmed = query.trim();
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) {
    return trimmed;
  }
  const named = tokens.filter(
    (token) => matchingRelatedPages(token).length > 0 || matchingEmployeeSections(token).length > 0,
  );
  if (named.length === 0 || named.length === tokens.length) {
    return trimmed;
  }
  const rest = tokens.filter((token) => !named.includes(token)).join(" ");
  return rest.length >= 2 ? rest : trimmed;
}

export function matchingEmployeeSections(query: string): EmployeeSectionName[] {
  const needle = normalize(query);
  if (needle.length < 2) {
    return [];
  }
  return EMPLOYEE_SECTION_NAMES.filter((section) => {
    const name = section.sectionName.toLowerCase();
    const label = section.label.toLowerCase();
    return (
      name.includes(needle) ||
      label.includes(needle) ||
      needle.includes(name) ||
      needle.includes(label) ||
      fuzzyTextMatch(needle, name) ||
      fuzzyTextMatch(needle, label)
    );
  });
}

export function employmentNumberMatches(employmentNumber: string, query: string): boolean {
  const number = normalize(employmentNumber);
  const needle = normalize(query);
  if (number === "" || needle.length < 2) {
    return false;
  }
  return number === needle || number.startsWith(needle);
}

export type RelatedEmployee = {
  employerId: number;
  employmentNumber: string;
};

/**
 * Related destinations for matched employees.
 * Employment-number matches get every related page.
 * A query that names a page or section keeps only those destinations.
 */
export function relatedTargets(
  query: string,
  employees: readonly RelatedEmployee[],
): Array<{ employee: RelatedEmployee; label: string; area?: string; sectionId?: number }> {
  const pages = matchingRelatedPages(query);
  const sections = matchingEmployeeSections(query);
  const named = pages.length > 0 || sections.length > 0;
  const lookup = employeeLookupQuery(query);
  const selected = named
    ? (lookup !== query.trim()
        ? employees
            .filter((employee) => employmentNumberMatches(employee.employmentNumber, lookup))
            .slice(0, 5)
        : employees.slice(0, 5))
    : employees.filter((employee) => employmentNumberMatches(employee.employmentNumber, query)).slice(0, 3);

  const targets: Array<{ employee: RelatedEmployee; label: string; area?: string; sectionId?: number }> = [];
  for (const employee of selected) {
    if (named) {
      for (const page of pages) {
        targets.push({ employee, label: page.label, area: page.area });
      }
      for (const section of sections) {
        targets.push({ employee, label: section.label, sectionId: section.sectionId });
      }
      continue;
    }
    for (const page of EMPLOYEE_RELATED_PAGES) {
      targets.push({ employee, label: page.label, area: page.area });
    }
  }
  return targets;
}
