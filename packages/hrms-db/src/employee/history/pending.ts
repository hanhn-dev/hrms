import type { HrmsDb } from "../../shared/client";
import { asIso } from "../../shared/iso";
import { loadCatalogueOptionMaps, loadHistoryCatalogue } from "./catalogue";
import { compareTimeStampDesc } from "./dates";
import { groupFieldChangesIntoEvents } from "./diff";
import {
  displayHistoryCell,
  pendingCellValue,
} from "./display-value";
import { loadPersonalLookupMaps } from "./past-custom-fields";
import { loadEmployeeCountryId } from "./past-generic";
import { HISTORY_SECTIONS, sectionIdForName } from "./sections";
import type {
  CatalogueField,
  HistoryChangeEvent,
  HistoryChangeField,
  HistoryChangeType,
  HistoryEditor,
} from "./types";

type PendingDetailRow = {
  ChangeRequestId: number;
  RequestedDateUtc: Date | string | null;
  RequestedDate: Date | string | null;
  CreatedBy: number | null;
  SectionName: string | null;
  TableName: string | null;
  FieldName: string | null;
  OldValue: string | null;
  NewValue: string | null;
  TextValueOld: string | null;
  TextValueNew: string | null;
  IsNew: boolean | number | null;
  ChildRowId: number | null;
};

type CustomFieldMeta = {
  sectionId: number;
  fieldName: string;
  displayText: string;
  fieldTypeId: number | null;
};

function changeType(isNew: unknown): HistoryChangeType {
  if (isNew === true || isNew === 1 || isNew === "1") {
    return "ADDED";
  }
  return "MODIFIED";
}

function isCustomTable(tableName: string | null | undefined): boolean {
  const normalized = (tableName ?? "").trim().toLowerCase();
  return (
    normalized === "temployeedetailcustomfields" ||
    normalized === "custom fields"
  );
}

function isCustomSectionName(sectionName: string | null | undefined): boolean {
  return (sectionName ?? "").trim().toLowerCase() === "custom fields";
}

function sectionNameForId(sectionId: number): string | null {
  return HISTORY_SECTIONS.find((section) => section.sectionId === sectionId)?.name ?? null;
}

async function loadCustomFieldMeta(
  db: HrmsDb,
  employerId: number,
  countryId: number,
): Promise<Map<string, CustomFieldMeta>> {
  type Row = {
    FieldID: number;
    SectionID: number;
    FieldName: string | null;
    DisplayText: string | null;
    FieldTypeID: number | null;
    EmployerId: number;
    CountryID: number;
  };
  const rows = await db.$queryRaw<Row[]>`
    SELECT
        FieldID,
        SectionID,
        FieldName,
        DisplayText,
        FieldTypeID,
        EmployerId,
        CountryID
    FROM dbo.TEmployeeDetail_Fields
    WHERE EmployerId IN (${employerId}, 0)
      AND CountryID IN (${countryId}, 0)
      AND ISNULL(IsDeleted, 0) = 0
      AND ISNULL(IsActive, 0) = 1
      AND FieldEntity = N'Custom'
  `.catch(() => [] as Row[]);

  const ranked = new Map<string, { score: number; meta: CustomFieldMeta }>();
  for (const row of rows) {
    const displayText =
      row.DisplayText?.trim() || row.FieldName?.trim() || `Field ${row.FieldID}`;
    const fieldName = row.FieldName?.trim() || displayText;
    const meta: CustomFieldMeta = {
      sectionId: row.SectionID,
      fieldName,
      displayText,
      fieldTypeId: row.FieldTypeID,
    };
    const score =
      (row.EmployerId === employerId ? 0 : 2) +
      (row.CountryID === countryId ? 0 : 1);
    for (const key of [displayText.toLowerCase(), fieldName.toLowerCase()]) {
      const existing = ranked.get(key);
      if (!existing || score < existing.score) {
        ranked.set(key, { score, meta });
      }
    }
  }

  const out = new Map<string, CustomFieldMeta>();
  for (const [key, entry] of ranked) {
    out.set(key, entry.meta);
  }
  return out;
}

async function loadCustomValueLabels(
  db: HrmsDb,
): Promise<Map<string, string>> {
  const rows = await db
    .$queryRaw<Array<{ CustomValueId: number; CustomValue: string | null }>>`
      SELECT CustomValueId, CustomValue
      FROM dbo.TEmployeedetailCustomFieldvalues
    `
    .catch(() => [] as Array<{ CustomValueId: number; CustomValue: string | null }>);
  const map = new Map<string, string>();
  for (const row of rows) {
    if (row.CustomValue) {
      map.set(String(row.CustomValueId), row.CustomValue);
    }
  }
  return map;
}

function resolveCustomDropdownValue(
  raw: string,
  fieldTypeId: number | null | undefined,
  customValues: Map<string, string>,
): string {
  if (fieldTypeId == null || ![1, 2, 7].includes(fieldTypeId) || !raw) {
    return raw;
  }
  if (!raw.includes(",") && customValues.has(raw)) {
    return customValues.get(raw) ?? raw;
  }
  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return raw;
  }
  const resolved = parts.map((part) => customValues.get(part) ?? part);
  if (resolved.every((part, index) => part === parts[index])) {
    return raw.includes(",") ? raw.replace(/,/g, " & ") : raw;
  }
  return resolved.join(" & ");
}

function mergeLookupMaps(
  ...batches: Array<Map<string, Map<string, string>>>
): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>();
  for (const batch of batches) {
    for (const [key, map] of batch) {
      if (!out.has(key)) {
        out.set(key, map);
      }
    }
  }
  return out;
}

function catalogueMapsByDisplay(
  fields: CatalogueField[],
  optionMaps: Map<string, Map<string, string>>,
): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>();
  for (const field of fields) {
    const map =
      (field.dbColumn ? optionMaps.get(field.dbColumn) : undefined) ??
      optionMaps.get(field.fieldName) ??
      optionMaps.get(field.displayText);
    if (!map) {
      continue;
    }
    out.set(field.displayText, map);
    out.set(field.fieldName, map);
    if (field.dbColumn) {
      out.set(field.dbColumn, map);
    }
  }
  return out;
}

export async function loadPendingHistory(
  db: HrmsDb,
  input: {
    employerId: number;
    employeeId: number;
    section?: string | null;
    editors: Map<number, HistoryEditor>;
  },
): Promise<HistoryChangeEvent[]> {
  const rows = await db.$queryRaw<PendingDetailRow[]>`
    SELECT
        Header.ChangeRequestId,
        Header.RequestedDateUtc,
        Header.RequestedDate,
        Header.CreatedBy,
        Detail.SectionName,
        Detail.TableName,
        Detail.FieldName,
        Detail.OldValue,
        Detail.NewValue,
        Detail.TextValueOld,
        Detail.TextValueNew,
        Detail.IsNew,
        Detail.ChildRowId
    FROM dbo.TMyDetailsChangeRequests AS Header
    INNER JOIN dbo.TMyDetailsChangeRequestDetails AS Detail
        ON Detail.ChangeRequestId = Header.ChangeRequestId
    WHERE Header.EmployeeId = ${input.employeeId}
      AND Header.EmployerId = ${input.employerId}
      AND Header.IsApproved IS NULL
    ORDER BY Header.ChangeRequestId DESC, Detail.ChangeDetailsId ASC
  `;

  const countryId = await loadEmployeeCountryId(db, input.employeeId);
  const sectionIds = input.section
    ? [sectionIdForName(input.section)].filter(
        (id): id is number => typeof id === "number",
      )
    : HISTORY_SECTIONS.map((section) => section.sectionId);

  const [catalogue, personalMaps, customMeta, customValues] = await Promise.all([
    loadHistoryCatalogue(db, {
      employerId: input.employerId,
      countryId,
      sectionIds: sectionIds.length > 0 ? sectionIds : [1],
    }),
    loadPersonalLookupMaps(db),
    loadCustomFieldMeta(db, input.employerId, countryId),
    loadCustomValueLabels(db),
  ]);

  const catalogueFields = Array.from(catalogue.values()).flat();
  const optionMaps = await loadCatalogueOptionMaps(db, catalogueFields, {
    employerId: input.employerId,
    countryId,
    employeeId: input.employeeId,
  });
  const lookupMaps = mergeLookupMaps(
    personalMaps,
    catalogueMapsByDisplay(catalogueFields, optionMaps),
  );

  const buckets = new Map<
    string,
    {
      timeStamp: string;
      editorEmployeeId: number | null;
      section: string;
      changes: HistoryChangeField[];
    }
  >();

  for (const row of rows) {
    const fieldName = (row.FieldName ?? "").trim() || "Field";
    const custom =
      isCustomTable(row.TableName) || isCustomSectionName(row.SectionName)
        ? customMeta.get(fieldName.toLowerCase())
        : undefined;

    let section =
      (row.SectionName ?? "").trim() ||
      (custom ? sectionNameForId(custom.sectionId) : null) ||
      "Unknown";

    if (custom) {
      section = sectionNameForId(custom.sectionId) ?? section;
      if (isCustomSectionName(section)) {
        section = sectionNameForId(custom.sectionId) ?? "Personal Details";
      }
    }

    if (input.section && section !== input.section) {
      continue;
    }

    const timeStamp =
      asIso(row.RequestedDateUtc) ??
      asIso(row.RequestedDate) ??
      new Date(0).toISOString();
    const key = `${row.ChangeRequestId}|${section}`;

    let oldRaw = pendingCellValue(row.TextValueOld, row.OldValue);
    let newRaw = pendingCellValue(row.TextValueNew, row.NewValue);

    if (custom) {
      oldRaw = resolveCustomDropdownValue(oldRaw, custom.fieldTypeId, customValues);
      newRaw = resolveCustomDropdownValue(newRaw, custom.fieldTypeId, customValues);
    }

    const label = custom?.displayText || fieldName;
    const change: HistoryChangeField = {
      field: label,
      oldValue: displayHistoryCell(label, oldRaw, lookupMaps),
      newValue: displayHistoryCell(label, newRaw, lookupMaps),
      changeType: changeType(row.IsNew),
    };

    const existing = buckets.get(key);
    if (existing) {
      existing.changes.push(change);
      continue;
    }
    buckets.set(key, {
      timeStamp,
      editorEmployeeId: row.CreatedBy,
      section,
      changes: [change],
    });
  }

  const events: HistoryChangeEvent[] = [];
  for (const bucket of buckets.values()) {
    const [event] = groupFieldChangesIntoEvents(
      bucket.section,
      bucket.changes.map((change) => ({
        timeStamp: bucket.timeStamp,
        editorEmployeeId: bucket.editorEmployeeId,
        change,
      })),
      input.editors,
    );
    if (event) {
      events.push(event);
    }
  }

  events.sort((a, b) => {
    const byTime = compareTimeStampDesc(a.timeStamp, b.timeStamp);
    if (byTime !== 0) {
      return byTime;
    }
    return a.section.localeCompare(b.section);
  });
  return events;
}
