import type { HrmsDb } from "../../shared/client";
import {
  displayOrNotSet,
  groupFieldChangesIntoEvents,
  normalizeDisplayValue,
} from "./diff";
import { formatHistoryDateDisplay } from "./display-value";
import { asNumber, asTimeStampIso, isTruthyDeleted } from "./sql";
import type { HistoryChangeEvent, HistoryChangeField, HistoryEditor } from "./types";

function putMap(
  maps: Map<string, Map<string, string>>,
  keys: string[],
  entries: Array<[string, string]>,
): void {
  const map = new Map<string, string>();
  for (const [id, label] of entries) {
    if (id && label) {
      map.set(id, label);
    }
  }
  if (map.size === 0) {
    return;
  }
  for (const key of keys) {
    maps.set(key, map);
  }
}

/**
 * Resolve Personal Details lookup ids the same way
 * SP_Mydetails_Enhanced_GetEmpPersonalHistoryDetails does.
 */
export async function loadPersonalLookupMaps(
  db: HrmsDb,
): Promise<Map<string, Map<string, string>>> {
  const maps = new Map<string, Map<string, string>>();
  try {
    const [titles, marital, genders, religions, languages, states] =
      await Promise.all([
        db.$queryRaw<Array<{ ID: number; PersonalTitle: string | null }>>`
          SELECT ID, PersonalTitle FROM dbo.TPersonalTitle
        `.catch(() => [] as Array<{ ID: number; PersonalTitle: string | null }>),
        db.$queryRaw<Array<{ id: number; MaritalStatus: string | null }>>`
          SELECT id, MaritalStatus FROM dbo.TMaritalStatus
        `.catch(() => [] as Array<{ id: number; MaritalStatus: string | null }>),
        db.$queryRaw<Array<{ ID: number; Gender: string | null }>>`
          SELECT ID, Gender FROM dbo.TGender
        `.catch(() => [] as Array<{ ID: number; Gender: string | null }>),
        db.$queryRaw<Array<{ ReligionId: number; Religion: string | null }>>`
          SELECT ReligionId, Religion FROM dbo.TReligion
        `.catch(() => [] as Array<{ ReligionId: number; Religion: string | null }>),
        db.$queryRaw<Array<{ LanguageId: number; LanguageName: string | null }>>`
          SELECT LanguageId, LanguageName FROM dbo.TLanguage
        `.catch(
          () => [] as Array<{ LanguageId: number; LanguageName: string | null }>,
        ),
        db.$queryRaw<
          Array<{ StateCode: string | null; StateName: string | null }>
        >`
          SELECT StateCode, StateName FROM dbo.TCountryStates
        `.catch(
          () => [] as Array<{ StateCode: string | null; StateName: string | null }>,
        ),
      ]);

    putMap(
      maps,
      ["TitleID", "TitleId", "Title"],
      titles
        .filter((row) => row.PersonalTitle)
        .map((row) => [String(row.ID), row.PersonalTitle!]),
    );

    putMap(
      maps,
      ["MaritalStatusID", "MaritalStatusId", "MaritalStatus", "Marital Status"],
      marital
        .filter((row) => row.MaritalStatus)
        .map((row) => [String(row.id), row.MaritalStatus!]),
    );

    const genderEntries = genders
      .filter((row) => row.Gender)
      .map((row) => [String(row.ID), row.Gender!] as [string, string]);
    if (genderEntries.length === 0) {
      genderEntries.push(["1", "Male"], ["2", "Female"]);
    }
    putMap(maps, ["Gender"], genderEntries);

    putMap(
      maps,
      ["Religionid", "ReligionId", "Religion"],
      religions
        .filter((row) => row.Religion)
        .map((row) => [String(row.ReligionId), row.Religion!]),
    );

    putMap(
      maps,
      [
        "LanguageReadIds",
        "LanguageWriteIds",
        "LanguageSpeakIds",
        "Language Read",
        "Language Write",
        "Language Speak",
      ],
      languages
        .filter((row) => row.LanguageName)
        .map((row) => [String(row.LanguageId), row.LanguageName!]),
    );

    putMap(
      maps,
      ["State", "StateID", "StateId", "State of Birth", "StateofBirth"],
      states
        .filter((row) => row.StateCode && row.StateName)
        .map((row) => [row.StateCode!, row.StateName!]),
    );
  } catch {
    // Lookups are best-effort; raw ids still usable.
  }
  return maps;
}

export function applyPersonalLookups(
  values: Record<string, string>,
  maps: Map<string, Map<string, string>>,
  row: Record<string, unknown>,
): Record<string, string> {
  const next = { ...values };

  for (const key of [
    "ShowBirthday",
    "showBirthday",
    "Send Birthday Notification",
  ]) {
    if (key in row || next[key] !== undefined) {
      const raw = row[key] ?? next[key];
      const yes =
        raw === true ||
        raw === 1 ||
        raw === "1" ||
        String(raw).toLowerCase() === "yes";
      next[key] = yes ? "Yes" : "No";
      break;
    }
  }

  for (const dateKey of ["DOB", "Date of Birth", "WeddingDate", "Wedding Date"]) {
    if (next[dateKey] !== undefined) {
      const formatted = formatHistoryDateDisplay(next[dateKey]);
      if (formatted) {
        next[dateKey] = formatted;
      }
    }
  }

  for (const [column, map] of maps) {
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
    const label = map.get(raw);
    if (label) {
      next[column] = label;
    }
  }
  return next;
}

/**
 * Custom field history for a My Details section, matching the
 * SP UNION over TEmployeedetailCustomFieldshistory.
 */
export async function loadSectionCustomFieldHistory(
  db: HrmsDb,
  input: {
    employeeId: number;
    sectionId: number;
    sectionName: string;
    from: Date | null;
    toExclusive: Date | null;
    editors: Map<number, HistoryEditor>;
  },
): Promise<HistoryChangeEvent[]> {
  type CustomRow = {
    HistoryCustomFieldId: number;
    CustFieldID: number;
    FieldName: string | null;
    DisplayText: string | null;
    CustomValue: string | null;
    ModifiedBy: number | null;
    ModifiedDateUtc: Date | string | null;
    Isdelete: boolean | number | null;
  };

  let rows: CustomRow[] = [];
  try {
    rows =
      input.from && input.toExclusive
        ? await db.$queryRaw<CustomRow[]>`
            SELECT
                tc.HistoryCustomFieldId,
                tc.CustFieldID,
                tf.FieldName,
                tf.DisplayText,
                CASE
                  WHEN tf.FieldTypeID IN (1, 2, 7) THEN ISNULL((
                    SELECT STRING_AGG(v.CustomValue, ' & ')
                    FROM dbo.TEmployeedetailCustomFieldvalues AS v
                    WHERE CAST(v.CustomValueId AS VARCHAR(100)) IN (
                      SELECT value FROM STRING_SPLIT(CAST(tc.CustomValue AS VARCHAR(MAX)), ',')
                    )
                  ), REPLACE(CAST(tc.CustomValue AS VARCHAR(MAX)), ',', ' & '))
                  ELSE CAST(tc.CustomValue AS VARCHAR(MAX))
                END AS CustomValue,
                tc.ModifiedBy,
                tc.ModifiedDateUtc,
                tc.Isdelete
            FROM dbo.TEmployeedetailCustomFieldshistory AS tc
            INNER JOIN dbo.TEmployeeDetail_Fields AS tf
                ON tf.FieldID = tc.CustFieldID
            WHERE tc.EmployeeId = ${input.employeeId}
              AND tf.SectionID = ${input.sectionId}
              AND ISNULL(tf.IsDeleted, 0) = 0
              AND tc.ModifiedDateUtc >= ${input.from}
              AND tc.ModifiedDateUtc < ${input.toExclusive}
            ORDER BY tc.CustFieldID, tc.ModifiedDateUtc ASC, tc.HistoryCustomFieldId ASC
          `
        : await db.$queryRaw<CustomRow[]>`
            SELECT
                tc.HistoryCustomFieldId,
                tc.CustFieldID,
                tf.FieldName,
                tf.DisplayText,
                CASE
                  WHEN tf.FieldTypeID IN (1, 2, 7) THEN ISNULL((
                    SELECT STRING_AGG(v.CustomValue, ' & ')
                    FROM dbo.TEmployeedetailCustomFieldvalues AS v
                    WHERE CAST(v.CustomValueId AS VARCHAR(100)) IN (
                      SELECT value FROM STRING_SPLIT(CAST(tc.CustomValue AS VARCHAR(MAX)), ',')
                    )
                  ), REPLACE(CAST(tc.CustomValue AS VARCHAR(MAX)), ',', ' & '))
                  ELSE CAST(tc.CustomValue AS VARCHAR(MAX))
                END AS CustomValue,
                tc.ModifiedBy,
                tc.ModifiedDateUtc,
                tc.Isdelete
            FROM dbo.TEmployeedetailCustomFieldshistory AS tc
            INNER JOIN dbo.TEmployeeDetail_Fields AS tf
                ON tf.FieldID = tc.CustFieldID
            WHERE tc.EmployeeId = ${input.employeeId}
              AND tf.SectionID = ${input.sectionId}
              AND ISNULL(tf.IsDeleted, 0) = 0
            ORDER BY tc.CustFieldID, tc.ModifiedDateUtc ASC, tc.HistoryCustomFieldId ASC
          `;
  } catch {
    return [];
  }

  const byField = new Map<number, CustomRow[]>();
  for (const row of rows) {
    const list = byField.get(row.CustFieldID) ?? [];
    list.push(row);
    byField.set(row.CustFieldID, list);
  }

  const fromMs = input.from?.getTime() ?? null;
  const toMs = input.toExclusive?.getTime() ?? null;
  const fieldRows: Array<{
    timeStamp: string;
    editorEmployeeId: number | null;
    change: HistoryChangeField;
  }> = [];

  for (const series of byField.values()) {
    for (let i = 0; i < series.length; i++) {
      const curr = series[i]!;
      const prev = i === 0 ? null : series[i - 1]!;
      const timeStamp = asTimeStampIso(curr.ModifiedDateUtc);
      if (!timeStamp) {
        continue;
      }
      const ms = new Date(timeStamp).getTime();
      if (fromMs != null && ms < fromMs) {
        continue;
      }
      if (toMs != null && ms >= toMs) {
        continue;
      }

      const label =
        curr.DisplayText?.trim() ||
        curr.FieldName?.trim() ||
        `Field ${curr.CustFieldID}`;
      const removed = isTruthyDeleted(curr.Isdelete);
      const newValue = removed ? "" : normalizeDisplayValue(curr.CustomValue);
      const oldValue = prev ? normalizeDisplayValue(prev.CustomValue) : "";

      if (removed) {
        fieldRows.push({
          timeStamp,
          editorEmployeeId: asNumber(curr.ModifiedBy),
          change: {
            field: label,
            oldValue: displayOrNotSet(oldValue || newValue),
            newValue: "NOT SET",
            changeType: "REMOVED",
          },
        });
        continue;
      }

      if (!prev) {
        fieldRows.push({
          timeStamp,
          editorEmployeeId: asNumber(curr.ModifiedBy),
          change: {
            field: label,
            oldValue: "NOT SET",
            newValue: newValue === "" ? "" : displayOrNotSet(newValue),
            changeType: "ADDED",
          },
        });
        continue;
      }
      if (newValue === oldValue) {
        continue;
      }
      fieldRows.push({
        timeStamp,
        editorEmployeeId: asNumber(curr.ModifiedBy),
        change: {
          field: label,
          oldValue: displayOrNotSet(oldValue),
          newValue: displayOrNotSet(newValue),
          changeType:
            oldValue === "" && newValue !== ""
              ? "ADDED"
              : newValue === ""
                ? "REMOVED"
                : "MODIFIED",
        },
      });
    }
  }

  return groupFieldChangesIntoEvents(input.sectionName, fieldRows, input.editors);
}

export async function gatherCustomFieldEditorIds(
  db: HrmsDb,
  input: {
    employeeId: number;
    sectionId: number | null;
    from: Date | null;
    toExclusive: Date | null;
  },
): Promise<number[]> {
  try {
    const rows =
      input.from && input.toExclusive && input.sectionId != null
        ? await db.$queryRaw<Array<{ ModifiedBy: number | null }>>`
            SELECT DISTINCT tc.ModifiedBy
            FROM dbo.TEmployeedetailCustomFieldshistory AS tc
            INNER JOIN dbo.TEmployeeDetail_Fields AS tf
                ON tf.FieldID = tc.CustFieldID
            WHERE tc.EmployeeId = ${input.employeeId}
              AND tf.SectionID = ${input.sectionId}
              AND tc.ModifiedDateUtc >= ${input.from}
              AND tc.ModifiedDateUtc < ${input.toExclusive}
          `
        : input.from && input.toExclusive
          ? await db.$queryRaw<Array<{ ModifiedBy: number | null }>>`
              SELECT DISTINCT ModifiedBy
              FROM dbo.TEmployeedetailCustomFieldshistory
              WHERE EmployeeId = ${input.employeeId}
                AND ModifiedDateUtc >= ${input.from}
                AND ModifiedDateUtc < ${input.toExclusive}
            `
          : input.sectionId != null
            ? await db.$queryRaw<Array<{ ModifiedBy: number | null }>>`
                SELECT DISTINCT tc.ModifiedBy
                FROM dbo.TEmployeedetailCustomFieldshistory AS tc
                INNER JOIN dbo.TEmployeeDetail_Fields AS tf
                    ON tf.FieldID = tc.CustFieldID
                WHERE tc.EmployeeId = ${input.employeeId}
                  AND tf.SectionID = ${input.sectionId}
              `
            : await db.$queryRaw<Array<{ ModifiedBy: number | null }>>`
                SELECT DISTINCT ModifiedBy
                FROM dbo.TEmployeedetailCustomFieldshistory
                WHERE EmployeeId = ${input.employeeId}
              `;
    return rows
      .map((row) => row.ModifiedBy)
      .filter((id): id is number => typeof id === "number" && id > 0);
  } catch {
    return [];
  }
}
