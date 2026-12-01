import type { HrmsDb } from "../../shared/client";
import { employeeIdSchema, parseEmployerId } from "../../shared/ids";
import { loadHistoryCatalogue } from "./catalogue";
import { compareTimeStampDesc, resolveHistoryDateWindow } from "./dates";
import { mergeEventsByStampEditor } from "./display-value";
import { loadHistoryEditors } from "./editors";
import { loadFutureHistory } from "./future";
import { gatherBankEditorIds, loadBankHistory } from "./past-bank";
import { gatherCustomFieldEditorIds, loadSectionCustomFieldHistory } from "./past-custom-fields";
import {
  gatherEmploymentEditorIds,
  loadEmploymentHistory,
} from "./past-employment";
import { loadEmployeeCountryId, loadPastSectionFromSpec } from "./past-generic";
import {
  loadDomainHistory,
  loadSkillHistory,
  loadVisaHistory,
} from "./past-skill-domain";
import { loadPendingHistory } from "./pending";
import { PAST_TABLE_SPECS } from "./registry";
import {
  HISTORY_SECTIONS,
  isHistorySectionName,
  resolveHistorySectionName,
  sectionIdForName,
} from "./sections";
import { sqlIdent, sqlTable } from "./sql";
import type {
  HistoryChangeEvent,
  HistoryChangeResponse,
  HistoryEditor,
  LoadEmployeeHistoryInput,
} from "./types";

function normalizeFieldFilter(fields: string[] | null | undefined): string[] {
  if (!fields || fields.length === 0) {
    return [];
  }
  return Array.from(
    new Set(
      fields
        .map((field) => field.trim())
        .filter((field) => field.length > 0),
    ),
  );
}

export function filterEventsByFields(
  events: HistoryChangeEvent[],
  fields: string[],
): HistoryChangeEvent[] {
  if (fields.length === 0) {
    return events;
  }
  const wanted = new Set(fields.map((field) => field.toLowerCase()));
  return events
    .map((event) => ({
      ...event,
      changes: event.changes.filter((change) =>
        wanted.has(change.field.toLowerCase()),
      ),
    }))
    .filter((event) => event.changes.length > 0);
}

function mergeSortPage(
  events: HistoryChangeEvent[],
  pageNumber: number,
  pageSize: number,
): HistoryChangeResponse {
  const sorted = [...events].sort((a, b) => {
    const byTime = compareTimeStampDesc(a.timeStamp, b.timeStamp);
    if (byTime !== 0) {
      return byTime;
    }
    const bySection = a.section.localeCompare(b.section);
    if (bySection !== 0) {
      return bySection;
    }
    return a.editor.id.localeCompare(b.editor.id);
  });
  const totalItems = sorted.length;
  const start = Math.max(0, (pageNumber - 1) * pageSize);
  return {
    totalItems,
    data: sorted.slice(start, start + pageSize),
  };
}

async function gatherEditorIdsFromTable(
  db: HrmsDb,
  input: {
    table: string;
    employeeIdColumn: string;
    editorColumn: string;
    timestampColumn: string;
    employeeId: number;
    from: Date | null;
    toExclusive: Date | null;
  },
): Promise<number[]> {
  try {
    const tableSql = sqlTable(input.table);
    const empCol = sqlIdent(input.employeeIdColumn);
    const editorCol = sqlIdent(input.editorColumn);
    const tsCol = sqlIdent(input.timestampColumn);
    const rows =
      input.from && input.toExclusive
        ? await db.$queryRaw<Array<{ EditorId: number | null }>>`
            SELECT DISTINCT ${editorCol} AS EditorId
            FROM ${tableSql}
            WHERE ${empCol} = ${input.employeeId}
              AND ${tsCol} >= ${input.from}
              AND ${tsCol} < ${input.toExclusive}
          `
        : await db.$queryRaw<Array<{ EditorId: number | null }>>`
            SELECT DISTINCT ${editorCol} AS EditorId
            FROM ${tableSql}
            WHERE ${empCol} = ${input.employeeId}
          `;
    return rows
      .map((row) => row.EditorId)
      .filter((id): id is number => typeof id === "number" && id > 0);
  } catch {
    return [];
  }
}

async function gatherPastEditorIds(
  db: HrmsDb,
  input: {
    employeeId: number;
    from: Date | null;
    toExclusive: Date | null;
    sectionFilter: string | null;
  },
): Promise<number[]> {
  const want = (name: string) => !input.sectionFilter || input.sectionFilter === name;
  const tasks: Array<Promise<number[]>> = [];

  for (const spec of PAST_TABLE_SPECS) {
    if (!want(spec.sectionName)) {
      continue;
    }
    tasks.push(
      gatherEditorIdsFromTable(db, {
        table: spec.historyTable,
        employeeIdColumn: spec.employeeIdColumn,
        editorColumn: spec.historyEditorColumn,
        timestampColumn: spec.historyTimestampColumn,
        employeeId: input.employeeId,
        from: input.from,
        toExclusive: input.toExclusive,
      }),
    );
    tasks.push(
      gatherCustomFieldEditorIds(db, {
        employeeId: input.employeeId,
        sectionId: spec.sectionId,
        from: input.from,
        toExclusive: input.toExclusive,
      }),
    );
  }

  if (want("Skill Details")) {
    tasks.push(
      gatherEditorIdsFromTable(db, {
        table: "TEmployeeskillhistoryDetails",
        employeeIdColumn: "EmployeeId",
        editorColumn: "LastUpdatedBy",
        timestampColumn: "LastModifyOnUtcTime",
        employeeId: input.employeeId,
        from: input.from,
        toExclusive: input.toExclusive,
      }),
    );
    tasks.push(
      gatherCustomFieldEditorIds(db, {
        employeeId: input.employeeId,
        sectionId: 2,
        from: input.from,
        toExclusive: input.toExclusive,
      }),
    );
  }
  if (want("Domain Details")) {
    tasks.push(
      gatherEditorIdsFromTable(db, {
        table: "TEmpDomainHistoryDetails",
        employeeIdColumn: "EmployeeId",
        editorColumn: "LastModifiedBy",
        timestampColumn: "LastModifyOnUtcTime",
        employeeId: input.employeeId,
        from: input.from,
        toExclusive: input.toExclusive,
      }),
    );
    tasks.push(
      gatherCustomFieldEditorIds(db, {
        employeeId: input.employeeId,
        sectionId: 3,
        from: input.from,
        toExclusive: input.toExclusive,
      }),
    );
  }
  if (want("Current Employment Details")) {
    tasks.push(gatherEmploymentEditorIds(db, input));
    tasks.push(
      gatherCustomFieldEditorIds(db, {
        employeeId: input.employeeId,
        sectionId: 14,
        from: input.from,
        toExclusive: input.toExclusive,
      }),
    );
  }
  if (want("Passport Details")) {
    tasks.push(
      gatherEditorIdsFromTable(db, {
        table: "TEmployeeVisaInfoHistory",
        employeeIdColumn: "EmployeeId",
        editorColumn: "UpdatedBy",
        timestampColumn: "UpdatedDateUtcTime",
        employeeId: input.employeeId,
        from: input.from,
        toExclusive: input.toExclusive,
      }),
    );
  }
  if (want("Bank Details")) {
    tasks.push(gatherBankEditorIds(db, input));
    tasks.push(
      gatherCustomFieldEditorIds(db, {
        employeeId: input.employeeId,
        sectionId: 7,
        from: input.from,
        toExclusive: input.toExclusive,
      }),
    );
  }

  const batches = await Promise.all(tasks);
  return Array.from(new Set(batches.flat()));
}

async function loadPastEvents(
  db: HrmsDb,
  input: {
    employerId: number;
    employeeId: number;
    section?: string | null;
    from: Date | null;
    toExclusive: Date | null;
    editors: Map<number, HistoryEditor>;
  },
): Promise<HistoryChangeEvent[]> {
  const countryId = await loadEmployeeCountryId(db, input.employeeId);
  const sectionFilter =
    input.section && isHistorySectionName(input.section) ? input.section : null;

  const specs = sectionFilter
    ? PAST_TABLE_SPECS.filter((spec) => spec.sectionName === sectionFilter)
    : PAST_TABLE_SPECS;

  const sectionIds = Array.from(
    new Set([
      ...specs.map((spec) => spec.sectionId),
      ...(!sectionFilter || sectionFilter === "Skill Details" ? [2] : []),
      ...(!sectionFilter || sectionFilter === "Domain Details" ? [3] : []),
      ...(!sectionFilter || sectionFilter === "Current Employment Details"
        ? [14]
        : []),
      ...(!sectionFilter || sectionFilter === "Bank Details" ? [7] : []),
    ]),
  );

  const catalogue = await loadHistoryCatalogue(db, {
    employerId: input.employerId,
    countryId,
    sectionIds,
  });

  const loaders: Array<Promise<HistoryChangeEvent[]>> = [];

  for (const spec of specs) {
    loaders.push(
      loadPastSectionFromSpec(db, {
        spec,
        employerId: input.employerId,
        countryId,
        employeeId: input.employeeId,
        from: input.from,
        toExclusive: input.toExclusive,
        catalogueFields: catalogue.get(spec.sectionId) ?? [],
        editors: input.editors,
      }),
    );
  }
  if (!sectionFilter || sectionFilter === "Skill Details") {
    loaders.push(
      (async () => {
        const base = await loadSkillHistory(db, {
          employeeId: input.employeeId,
          from: input.from,
          toExclusive: input.toExclusive,
          editors: input.editors,
        });
        const custom = await loadSectionCustomFieldHistory(db, {
          employeeId: input.employeeId,
          sectionId: 2,
          sectionName: "Skill Details",
          from: input.from,
          toExclusive: input.toExclusive,
          editors: input.editors,
        });
        return mergeEventsByStampEditor(base, custom);
      })(),
    );
  }
  if (!sectionFilter || sectionFilter === "Domain Details") {
    loaders.push(
      (async () => {
        const base = await loadDomainHistory(db, {
          employeeId: input.employeeId,
          from: input.from,
          toExclusive: input.toExclusive,
          editors: input.editors,
        });
        const custom = await loadSectionCustomFieldHistory(db, {
          employeeId: input.employeeId,
          sectionId: 3,
          sectionName: "Domain Details",
          from: input.from,
          toExclusive: input.toExclusive,
          editors: input.editors,
        });
        return mergeEventsByStampEditor(base, custom);
      })(),
    );
  }
  if (!sectionFilter || sectionFilter === "Current Employment Details") {
    loaders.push(
      loadEmploymentHistory(db, {
        employeeId: input.employeeId,
        from: input.from,
        toExclusive: input.toExclusive,
        editors: input.editors,
      }),
    );
  }
  if (!sectionFilter || sectionFilter === "Passport Details") {
    loaders.push(
      loadVisaHistory(db, {
        employeeId: input.employeeId,
        from: input.from,
        toExclusive: input.toExclusive,
        editors: input.editors,
      }),
    );
  }
  if (!sectionFilter || sectionFilter === "Bank Details") {
    loaders.push(
      loadBankHistory(db, {
        employeeId: input.employeeId,
        from: input.from,
        toExclusive: input.toExclusive,
        editors: input.editors,
      }),
    );
  }

  const batches = await Promise.all(loaders);
  return batches.flat();
}

/**
 * Load employee My Details–style history changes without calling history SPs
 * or building JSON in SQL. Aggregation happens in TypeScript.
 */
export async function loadEmployeeHistoryChanges(
  db: HrmsDb,
  input: LoadEmployeeHistoryInput,
): Promise<HistoryChangeResponse> {
  const employerId = parseEmployerId(input.employerId);
  const employeeId = employeeIdSchema.parse(input.employeeId);
  const pageNumber = Math.max(1, input.pageNumber ?? 1);
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 30));
  const fields = normalizeFieldFilter(input.fields);
  const section = resolveHistorySectionName(
    input.section,
    input.type === "Future"
      ? "Current Employment Details"
      : HISTORY_SECTIONS[0]!.name,
  );

  if (input.type === "Pending") {
    const pendingRows = await db.$queryRaw<Array<{ CreatedBy: number | null }>>`
      SELECT DISTINCT CreatedBy
      FROM dbo.TMyDetailsChangeRequests
      WHERE EmployeeId = ${employeeId}
        AND EmployerId = ${employerId}
        AND IsApproved IS NULL
    `;
    const editors = await loadHistoryEditors(
      db,
      pendingRows.map((row) => row.CreatedBy).filter((id): id is number => id != null),
    );
    const events = filterEventsByFields(
      await loadPendingHistory(db, {
        employerId,
        employeeId,
        section,
        editors,
      }),
      fields,
    );
    return mergeSortPage(events, pageNumber, pageSize);
  }

  if (input.type === "Future") {
    if (section && section !== "Current Employment Details") {
      return { totalItems: 0, data: [] };
    }
    const futureEditors = await db
      .$queryRaw<Array<{ UpdatedBy: number | null }>>`
        SELECT DISTINCT UpdatedBy
        FROM dbo.TEmployeeFutureInfo
        WHERE EmployeeId = ${employeeId}
          AND ISNULL(IsDeleted, 0) = 0
          AND recordstatus = 'I'
      `
      .catch(() => [] as Array<{ UpdatedBy: number | null }>);
    const editors = await loadHistoryEditors(
      db,
      futureEditors.map((row) => row.UpdatedBy).filter((id): id is number => id != null),
    );
    const events = filterEventsByFields(
      await loadFutureHistory(db, { employerId, employeeId, editors }),
      fields,
    );
    const futureOnly = events
      .map((event) => ({
        ...event,
        changes: event.changes.filter((change) => Boolean(change.futureTransId)),
      }))
      .filter((event) => event.changes.length > 0);
    return mergeSortPage(futureOnly, pageNumber, pageSize);
  }

  const window = resolveHistoryDateWindow({
    from: input.from,
    to: input.to,
  });
  const editorIds = await gatherPastEditorIds(db, {
    employeeId,
    from: window.from,
    toExclusive: window.toExclusive,
    sectionFilter: section,
  });
  const editors = await loadHistoryEditors(db, editorIds);
  const events = filterEventsByFields(
    await loadPastEvents(db, {
      employerId,
      employeeId,
      section,
      from: window.from,
      toExclusive: window.toExclusive,
      editors,
    }),
    fields,
  );
  return mergeSortPage(events, pageNumber, pageSize);
}

export function listHistorySectionOptions(): Array<{ name: string; label: string }> {
  return HISTORY_SECTIONS.map((section) => ({
    name: section.name,
    label: section.label,
  }));
}

export async function listHistoryFieldOptions(
  db: HrmsDb,
  input: {
    employerId: number;
    employeeId: number;
    section: string;
  },
): Promise<Array<{ value: string; label: string }>> {
  const employerId = parseEmployerId(input.employerId);
  const employeeId = employeeIdSchema.parse(input.employeeId);
  const section = resolveHistorySectionName(input.section);
  const sectionId = sectionIdForName(section);
  if (sectionId == null) {
    return [];
  }
  const countryId = await loadEmployeeCountryId(db, employeeId);
  const catalogue = await loadHistoryCatalogue(db, {
    employerId,
    countryId,
    sectionIds: [sectionId],
  });
  const fields = catalogue.get(sectionId) ?? [];
  const seen = new Set<string>();
  const options: Array<{ value: string; label: string }> = [];
  for (const field of fields) {
    const label = field.displayText || field.fieldName;
    const key = label.toLowerCase();
    if (!label || seen.has(key)) {
      continue;
    }
    seen.add(key);
    options.push({ value: label, label });
  }
  return options;
}
