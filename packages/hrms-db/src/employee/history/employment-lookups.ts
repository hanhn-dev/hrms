import type { HrmsDb } from "../../shared/client";
import { applyLookupMapsToValues } from "./display-value";

/**
 * Load employment FK → display name maps used by Future history
 * (Past employment already JOINs these in SQL).
 */
export async function loadEmploymentLookupMaps(
  db: HrmsDb,
  employerId: number,
): Promise<Map<string, Map<string, string>>> {
  const maps = new Map<string, Map<string, string>>();

  const put = (
    keys: string[],
    rows: Array<{ id: string; label: string }>,
  ): void => {
    const map = new Map<string, string>();
    for (const row of rows) {
      if (row.id && row.label) {
        map.set(row.id, row.label);
      }
    }
    if (map.size === 0) {
      return;
    }
    for (const key of keys) {
      maps.set(key, map);
    }
  };

  try {
    const [units, titles, roles, locations, calendars, shifts, types, categories] =
      await Promise.all([
        db.$queryRaw<Array<{ UnitId: number; UnitName: string | null }>>`
          SELECT UnitId, UnitName
          FROM dbo.TOrgHierarchyDetails
          WHERE Employerid = ${employerId}
        `.catch(() => [] as Array<{ UnitId: number; UnitName: string | null }>),
        db.$queryRaw<Array<{ ID: number; Title: string | null }>>`
          SELECT ID, Title
          FROM dbo.TTitle
          WHERE Employerid = ${employerId}
        `.catch(() => [] as Array<{ ID: number; Title: string | null }>),
        db.$queryRaw<
          Array<{ EmployeeRoleId: number; EmployeeRoleName: string | null }>
        >`
          SELECT EmployeeRoleId, EmployeeRoleName FROM dbo.TEmployeeRoleMaster
        `.catch(
          () =>
            [] as Array<{ EmployeeRoleId: number; EmployeeRoleName: string | null }>,
        ),
        db.$queryRaw<Array<{ LocationId: number; LocationName: string | null }>>`
          SELECT LocationId, LocationName FROM dbo.TLocation
        `.catch(
          () => [] as Array<{ LocationId: number; LocationName: string | null }>,
        ),
        db.$queryRaw<Array<{ CalendarId: number; CalendarName: string | null }>>`
          SELECT CalendarId, CalendarName
          FROM dbo.TCalendarMaster
          WHERE EmployerID = ${employerId}
        `.catch(
          () => [] as Array<{ CalendarId: number; CalendarName: string | null }>,
        ),
        db.$queryRaw<Array<{ ShiftId: number; ShiftName: string | null }>>`
          SELECT ShiftId, ShiftName
          FROM dbo.TSHIFTMASTER
          WHERE EmployerID = ${employerId}
        `.catch(() => [] as Array<{ ShiftId: number; ShiftName: string | null }>),
        db.$queryRaw<
          Array<{ EmploymentTypeID: number; EmploymentType: string | null }>
        >`
          SELECT EmploymentTypeID, EmploymentType
          FROM dbo.TMEmploymentTypes
          WHERE EmployerId = ${employerId} OR EmployerId = 0
        `.catch(
          () =>
            [] as Array<{ EmploymentTypeID: number; EmploymentType: string | null }>,
        ),
        db.$queryRaw<Array<{ ID: number; CategoryName: string | null }>>`
          SELECT ID, CategoryName
          FROM dbo.TCategory
          WHERE EmployerId = ${employerId} AND IsActive = 'Y'
        `.catch(() => [] as Array<{ ID: number; CategoryName: string | null }>),
      ]);

    put(
      ["BusinessUnitId", "Business Unit"],
      units
        .filter((row) => row.UnitName)
        .map((row) => ({ id: String(row.UnitId), label: row.UnitName! })),
    );
    put(
      ["Title", "Designation"],
      titles
        .filter((row) => row.Title)
        .map((row) => ({ id: String(row.ID), label: row.Title! })),
    );
    put(
      ["EmployeeRoleId", "Employee Role"],
      roles
        .filter((row) => row.EmployeeRoleName)
        .map((row) => ({
          id: String(row.EmployeeRoleId),
          label: row.EmployeeRoleName!,
        })),
    );
    put(
      ["LocationId", "Base Location"],
      locations
        .filter((row) => row.LocationName)
        .map((row) => ({
          id: String(row.LocationId),
          label: row.LocationName!,
        })),
    );
    put(
      ["CalendarId", "Calendar"],
      calendars
        .filter((row) => row.CalendarName)
        .map((row) => ({
          id: String(row.CalendarId),
          label: row.CalendarName!,
        })),
    );
    put(
      ["ShiftType", "Shift Type"],
      shifts
        .filter((row) => row.ShiftName)
        .map((row) => ({ id: String(row.ShiftId), label: row.ShiftName! })),
    );
    put(
      ["EmploymentTypeID", "Employment Type"],
      types
        .filter((row) => row.EmploymentType)
        .map((row) => ({
          id: String(row.EmploymentTypeID),
          label: row.EmploymentType!,
        })),
    );
    put(
      ["CategoryId", "Skill Category"],
      categories
        .filter((row) => row.CategoryName)
        .map((row) => ({ id: String(row.ID), label: row.CategoryName! })),
    );
  } catch {
    // best-effort
  }

  return maps;
}

export function applyEmploymentLookups(
  values: Record<string, string>,
  maps: Map<string, Map<string, string>>,
): Record<string, string> {
  return applyLookupMapsToValues(values, maps);
}

export async function resolveManagerNames(
  db: HrmsDb,
  employeeIds: number[],
  crossReporting: string,
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(employeeIds.filter((id) => id > 0)));
  const out = new Map<string, string>();
  if (unique.length === 0) {
    return out;
  }
  try {
    for (const id of unique) {
      const rows = await db.$queryRaw<Array<{ Name: string | null }>>`
        SELECT dbo.FN_GetEmployeeOrgName(${crossReporting}, ${id}) AS Name
      `.catch(() => [] as Array<{ Name: string | null }>);
      const name = rows[0]?.Name?.trim();
      if (name) {
        out.set(String(id), name);
      }
    }
  } catch {
    // best-effort
  }
  return out;
}
