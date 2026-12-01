import { Prisma } from "../../generated/prisma/client";
import { assertSelectOnly } from "../../dbs/select-guard";
import type { HrmsDb } from "../../shared/client";
import type { CatalogueField } from "./types";

type CatalogueRow = {
  SectionID: number;
  FieldID: number;
  FieldName: string | null;
  DisplayText: string | null;
  DisplayOrder: number | null;
  DB_Column: string | null;
  FieldEntity: string | null;
  FieldTypeID: number | null;
  FieldType_JSON_SQL: string | null;
  EmployerId: number;
  CountryID: number;
  IsHidden: boolean | number | null;
};

/**
 * Load active System/Country/Custom fields for the given section ids,
 * preferring tenant+country then falling back to EmployerId/CountryID = 0.
 */
export async function loadHistoryCatalogue(
  db: HrmsDb,
  input: {
    employerId: number;
    countryId: number;
    sectionIds: number[];
  },
): Promise<Map<number, CatalogueField[]>> {
  const result = new Map<number, CatalogueField[]>();
  if (input.sectionIds.length === 0) {
    return result;
  }

  const rows = await db.$queryRaw<CatalogueRow[]>`
    SELECT
        Field.SectionID,
        Field.FieldID,
        Field.FieldName,
        Field.DisplayText,
        Field.DisplayOrder,
        Field.DB_Column,
        Field.FieldEntity,
        Field.FieldTypeID,
        Field.FieldType_JSON_SQL,
        Field.EmployerId,
        Field.CountryID,
        Field.IsHidden
    FROM dbo.TEmployeeDetail_Fields AS Field
    WHERE Field.SectionID IN (${Prisma.join(input.sectionIds)})
      AND Field.EmployerId IN (${input.employerId}, 0)
      AND Field.CountryID IN (${input.countryId}, 0)
      AND ISNULL(Field.IsDeleted, 0) = 0
      AND ISNULL(Field.IsActive, 0) = 1
      AND Field.FieldEntity IN (N'System', N'Country', N'Custom')
    ORDER BY Field.SectionID, Field.DisplayOrder, Field.FieldID
  `;

  const ranked = new Map<string, { score: number; field: CatalogueField; sectionId: number }>();

  for (const row of rows) {
    if (row.IsHidden === true || row.IsHidden === 1) {
      continue;
    }
    const dbColumn =
      row.DB_Column?.trim() ||
      (row.FieldEntity === "Custom" ? null : row.FieldName?.trim() || null);
    const partitionKey = `${row.SectionID}|${
      row.FieldEntity === "Custom"
        ? `C:${row.FieldID}`
        : `S:${dbColumn ?? row.FieldName ?? row.FieldID}`
    }`;
    const score =
      (row.EmployerId === input.employerId ? 0 : 2) +
      (row.CountryID === input.countryId ? 0 : 1);
    const field: CatalogueField = {
      fieldId: row.FieldID,
      fieldName: row.FieldName?.trim() || `Field ${row.FieldID}`,
      displayText: row.DisplayText?.trim() || row.FieldName?.trim() || `Field ${row.FieldID}`,
      displayOrder: Number(row.DisplayOrder ?? 0),
      dbColumn,
      fieldEntity: row.FieldEntity,
      fieldTypeId: row.FieldTypeID,
      fieldTypeJsonSql: row.FieldType_JSON_SQL,
    };
    const existing = ranked.get(partitionKey);
    if (!existing || score < existing.score) {
      ranked.set(partitionKey, { score, field, sectionId: row.SectionID });
    }
  }

  for (const entry of ranked.values()) {
    const list = result.get(entry.sectionId) ?? [];
    list.push(entry.field);
    result.set(entry.sectionId, list);
  }

  for (const [sectionId, list] of result) {
    list.sort((a, b) => a.displayOrder - b.displayOrder || a.fieldId - b.fieldId);
    result.set(sectionId, list);
  }

  return result;
}

export function catalogueLabels(fields: CatalogueField[]): {
  labels: Record<string, string>;
  order: string[];
} {
  const labels: Record<string, string> = {};
  const order: string[] = [];
  for (const field of fields) {
    if (!field.dbColumn) {
      continue;
    }
    if (labels[field.dbColumn]) {
      continue;
    }
    labels[field.dbColumn] = field.displayText;
    order.push(field.dbColumn);
  }
  return { labels, order };
}

function parseStaticOptionArray(trimmed: string): Map<string, string> | null {
  if (!trimmed.startsWith("[")) {
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) {
      return null;
    }
    const map = new Map<string, string>();
    for (const item of parsed) {
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const id = String(
          rec.ID ?? rec.id ?? rec.Id ?? rec.value ?? rec.Value ?? "",
        );
        const label = String(
          rec.Value ??
            rec.value ??
            rec.label ??
            rec.Label ??
            rec.text ??
            rec.Text ??
            id,
        );
        if (id) {
          map.set(id, label);
        }
      }
    }
    return map.size > 0 ? map : null;
  } catch {
    return null;
  }
}

/** Parse static option arrays from FieldType_JSON_SQL when present. */
export function staticOptionMap(fields: CatalogueField[]): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>();
  for (const field of fields) {
    if (!field.fieldTypeJsonSql) {
      continue;
    }
    const map = parseStaticOptionArray(field.fieldTypeJsonSql.trim());
    if (!map) {
      continue;
    }
    const keys = [
      field.dbColumn,
      field.fieldName,
      field.displayText,
    ].filter((key): key is string => Boolean(key));
    for (const key of keys) {
      if (!out.has(key)) {
        out.set(key, map);
      }
    }
  }
  return out;
}

function bindLookupSql(
  sql: string,
  params: { employerId: number; countryId: number; employeeId: number },
): string {
  let next = sql;
  // Core API replaces the first `?` with employerId.
  if (/\?/.test(next)) {
    next = next.replace(/\?/, String(params.employerId));
  }
  next = next
    .replace(/@EmployerId\b/gi, String(params.employerId))
    .replace(/@CountryId\b/gi, String(params.countryId))
    .replace(/@EmployeeId\b/gi, String(params.employeeId));
  return next;
}

function optionMapFromRows(
  rows: Array<Record<string, unknown>>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of rows) {
    const keys = Object.keys(row);
    const idKey =
      keys.find((key) => key.toLowerCase() === "id") ??
      keys.find((key) => key.toLowerCase() === "value") ??
      keys[0];
    const labelKey =
      keys.find((key) => key.toLowerCase() === "value" && key !== idKey) ??
      keys.find((key) =>
        ["label", "text", "name", "displayname", "displaytext"].includes(
          key.toLowerCase(),
        ),
      ) ??
      keys.find((key) => key !== idKey) ??
      idKey;
    if (!idKey) {
      continue;
    }
    const id = String(row[idKey] ?? "").trim();
    const label = String(row[labelKey ?? idKey] ?? id).trim();
    if (id) {
      map.set(id, label || id);
    }
  }
  return map;
}

/**
 * Build id→label maps from FieldType_JSON_SQL — static JSON arrays and live SELECT lookups.
 * Failures are swallowed so a bad SQL string never blank the history page.
 */
export async function loadCatalogueOptionMaps(
  db: HrmsDb,
  fields: CatalogueField[],
  params: { employerId: number; countryId: number; employeeId: number },
): Promise<Map<string, Map<string, string>>> {
  const out = staticOptionMap(fields);
  const sqlCache = new Map<string, Map<string, string>>();

  for (const field of fields) {
    if (!field.fieldTypeJsonSql) {
      continue;
    }
    const trimmed = field.fieldTypeJsonSql.trim();
    if (!trimmed || trimmed.startsWith("[")) {
      continue;
    }

    let map = sqlCache.get(trimmed);
    if (!map) {
      map = new Map();
      try {
        const bound = bindLookupSql(trimmed, params);
        const selectSql = assertSelectOnly(bound);
        const rows = await db.$queryRawUnsafe<Array<Record<string, unknown>>>(
          selectSql,
        );
        map = optionMapFromRows(rows);
      } catch {
        map = new Map();
      }
      sqlCache.set(trimmed, map);
    }

    if (map.size === 0) {
      continue;
    }
    const keys = [
      field.dbColumn,
      field.fieldName,
      field.displayText,
    ].filter((key): key is string => Boolean(key));
    for (const key of keys) {
      if (!out.has(key)) {
        out.set(key, map);
      }
    }
  }

  return out;
}

export function applyOptionMaps(
  values: Record<string, string>,
  optionMaps: Map<string, Map<string, string>>,
): Record<string, string> {
  const next: Record<string, string> = { ...values };
  for (const [column, map] of optionMaps) {
    const raw = next[column];
    if (raw == null || raw === "") {
      continue;
    }
    if (raw.includes(",")) {
      const parts = raw
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      const resolved = parts.map((part) => map.get(part) ?? part);
      if (resolved.some((part, index) => part !== parts[index])) {
        next[column] = resolved.join(" & ");
      }
      continue;
    }
    const resolved = map.get(raw);
    if (resolved) {
      next[column] = resolved;
    }
  }
  return next;
}

/** Pure helpers exported for unit tests. */
export const __catalogueOptionTest = {
  parseStaticOptionArray,
  bindLookupSql,
  optionMapFromRows,
};
