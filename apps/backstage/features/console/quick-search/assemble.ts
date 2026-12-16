import type { ConsoleQuickSearchRecords } from "@hrms/db";
import {
  consoleEntityHref,
  employeeAreaHref,
  employeeSectionHref,
  employerHref,
  employerScreenHref,
} from "@/features/console/quick-search/hrefs";
import { rankConsoleHits } from "@/features/console/quick-search/rank";
import { relatedTargets } from "@/features/console/quick-search/related-pages";
import { matchingAppPages } from "@/features/console/quick-search/pages";
import {
  matchingConsoleScreens,
  OVERVIEW_SCREEN_EMPLOYER_ID,
  screenEmployerIds,
} from "@/features/console/quick-search/screens";
import type { ConsoleSearchHit } from "@/features/console/quick-search/types";
import {
  featureDeskHref,
  matchingFeatureGuides,
  type FeatureSearchDoc,
} from "@/features/employer/feature-desk/catalog";

function pushHit(hits: ConsoleSearchHit[], hit: ConsoleSearchHit | null): void {
  if (hit == null || hit.href === "") {
    return;
  }
  hits.push(hit);
}

function subtitle(parts: Array<string | null | undefined>): string {
  return parts
    .map((part) => part?.trim() ?? "")
    .filter((part) => part !== "")
    .join(" · ");
}

export function assembleConsoleHits(
  query: string,
  records: ConsoleQuickSearchRecords,
  employerId: number | null,
  features: readonly FeatureSearchDoc[] = [],
  roles: readonly string[] = [],
): ConsoleSearchHit[] {
  const hits: ConsoleSearchHit[] = [];

  for (const employee of records.employees) {
    const href = consoleEntityHref(employee.employerId, {
      kind: "employee",
      employmentNumber: employee.employmentNumber,
    });
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `employee:${employee.employerId}:${employee.employeeId}`,
            group: "employees",
            title: `${employee.fullName} (${employee.employmentNumber})`,
            subtitle: subtitle([
              employee.employerName,
              employee.workEmail,
              employee.employeeStatus,
            ]),
            href,
            employerId: employee.employerId,
          },
    );
  }

  const related = relatedTargets(query, records.employees);
  for (const target of related) {
    const employee = records.employees.find(
      (row) =>
        row.employerId === target.employee.employerId &&
        row.employmentNumber === target.employee.employmentNumber,
    );
    if (!employee) {
      continue;
    }
    const href =
      target.sectionId != null
        ? employeeSectionHref(employee.employerId, employee.employmentNumber, target.sectionId)
        : employeeAreaHref(employee.employerId, employee.employmentNumber, target.area ?? "profile");
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `related:${employee.employerId}:${employee.employmentNumber}:${target.sectionId ?? target.area}`,
            group: "related",
            title: `${target.label} · ${employee.fullName}`,
            subtitle: subtitle([employee.employmentNumber, employee.employerName]),
            href,
            employerId: employee.employerId,
          },
    );
  }

  for (const employer of records.employers) {
    const href = employerHref(employer.employerId);
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `employer:${employer.employerId}`,
            group: "employers",
            title: employer.employerName,
            subtitle: `Employer ${employer.employerId}`,
            href,
            employerId: employer.employerId,
          },
    );
  }

  const screens = matchingConsoleScreens(query);
  if (screens.length > 0) {
    const employerNames = new Map<number, string>();
    for (const employer of records.employers) {
      employerNames.set(employer.employerId, employer.employerName);
    }
    for (const employee of records.employees) {
      if (!employerNames.has(employee.employerId)) {
        employerNames.set(employee.employerId, employee.employerName);
      }
    }
    const fromSql =
      employerId != null
        ? [employerId]
        : screenEmployerIds([
            ...records.employers.map((row) => row.employerId),
            ...records.employees.map((row) => row.employerId),
            ...records.roles.map((row) => row.employerId),
            ...records.workflows.map((row) => row.employerId),
            ...records.fields.map((row) => row.employerId),
            ...records.uploads.map((row) => row.employerId),
            ...records.changeRequests.map((row) => row.employerId),
          ]);
    const ids = fromSql.length > 0 ? fromSql : [OVERVIEW_SCREEN_EMPLOYER_ID];
    for (const id of ids) {
      for (const screen of screens) {
        const href = employerScreenHref(id, screen.suffix);
        pushHit(
          hits,
          href == null
            ? null
            : {
                id: `screen:${id}:${screen.label}`,
                group: "screens",
                title: screen.label,
                subtitle: subtitle([employerNames.get(id) ?? `Employer ${id}`]),
                href,
                employerId: id,
              },
        );
      }
    }
  }

  for (const page of matchingAppPages(query, roles)) {
    pushHit(hits, {
      id: `page:${page.href}`,
      group: "pages",
      title: page.label,
      subtitle: page.href,
      href: page.href,
      employerId: null,
    });
  }

  for (const role of records.roles) {
    const href = consoleEntityHref(role.employerId, { kind: "role", roleId: role.roleId });
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `role:${role.employerId}:${role.roleId}`,
            group: "roles",
            title: role.roleName,
            subtitle: subtitle([role.roleType, role.employerName, `Role ${role.roleId}`]),
            href,
            employerId: role.employerId,
          },
    );
  }

  for (const workflow of records.workflows) {
    const href = consoleEntityHref(workflow.employerId, {
      kind: "workflow",
      workflowId: workflow.workflowId,
    });
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `workflow:${workflow.employerId}:${workflow.workflowId}`,
            group: "workflows",
            title: workflow.workflowName,
            subtitle: subtitle([workflow.moduleName, workflow.employerName]),
            href,
            employerId: workflow.employerId,
          },
    );
  }

  for (const group of records.workflowGroups) {
    const href = consoleEntityHref(group.employerId, {
      kind: "workflowGroup",
      roleId: group.roleId,
    });
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `workflow-group:${group.employerId}:${group.roleId}`,
            group: "workflows",
            title: group.roleName,
            subtitle: subtitle(["Workflow group", group.employerName]),
            href,
            employerId: group.employerId,
          },
    );
  }

  for (const page of records.workflowPages) {
    const href = consoleEntityHref(page.employerId, {
      kind: "workflowPage",
      pageName: page.modulePageName,
    });
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `workflow-page:${page.employerId}:${page.modulePageName}`,
            group: "workflows",
            title: page.modulePageName,
            subtitle: subtitle(["Workflow page", page.moduleName, page.employerName]),
            href,
            employerId: page.employerId,
          },
    );
  }

  for (const section of records.fieldSections) {
    const href = consoleEntityHref(section.employerId, {
      kind: "fieldSection",
      section: section.section,
    });
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `field-section:${section.employerId}:${section.section}`,
            group: "fields",
            title: section.section,
            subtitle: subtitle(["Field section", section.employerName]),
            href,
            employerId: section.employerId,
          },
    );
  }

  for (const field of records.fields) {
    const href = consoleEntityHref(field.employerId, {
      kind: "field",
      section: field.section,
      fieldName: field.fieldName,
    });
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `field:${field.employerId}:${field.fieldId}`,
            group: "fields",
            title: field.displayText?.trim() || field.fieldName,
            subtitle: subtitle([field.fieldName, field.section, field.employerName]),
            href,
            employerId: field.employerId,
          },
    );
  }

  for (const upload of records.uploads) {
    const href = consoleEntityHref(upload.employerId, {
      kind: "upload",
      uploadId: upload.uploadId,
    });
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `upload:${upload.employerId}:${upload.uploadId}`,
            group: "uploads",
            title: `Upload ${upload.uploadId}`,
            subtitle: subtitle([
              upload.status,
              upload.uploadType,
              upload.createdByName,
              upload.employerName,
            ]),
            href,
            employerId: upload.employerId,
          },
    );
  }

  for (const request of records.changeRequests) {
    const href = consoleEntityHref(request.employerId, {
      kind: "changeRequest",
      changeRequestId: request.changeRequestId,
    });
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `change-request:${request.employerId}:${request.changeRequestId}`,
            group: "changeRequests",
            title: `Request ${request.changeRequestId} · ${request.employeeName}`,
            subtitle: subtitle([
              request.employmentNumber,
              request.pageName,
              request.employerName,
            ]),
            href,
            employerId: request.employerId,
          },
    );
  }

  for (const item of records.separations ?? []) {
    const href = consoleEntityHref(
      item.employerId,
      item.kind === "termination"
        ? { kind: "separationTermination", terminationDetailId: item.caseId }
        : { kind: "separationResignation", resignationDetailId: item.caseId },
    );
    pushHit(
      hits,
      href == null
        ? null
        : {
            id: `separation:${item.kind}:${item.employerId}:${item.caseId}`,
            group: "separations",
            title: `${item.kind === "termination" ? "Termination" : "Resignation"} ${item.caseId} · ${item.employeeName}`,
            subtitle: subtitle([item.employmentNumber, item.approveStatus, item.employerName]),
            href,
            employerId: item.employerId,
          },
    );
  }

  if (employerId != null) {
    for (const feature of matchingFeatureGuides(query, features)) {
      pushHit(hits, {
        id: `feature:${employerId}:${feature.slug}`,
        group: "features",
        title: feature.title,
        subtitle: subtitle([feature.menu, feature.submenu]),
        href: featureDeskHref(employerId, feature.slug),
        employerId,
      });
    }
  }

  return rankConsoleHits(hits, query, employerId);
}
