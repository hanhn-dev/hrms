import { displayOrNotSet, normalizeDisplayValue } from "./diff";

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Prefer the human label when TextValue holds a raw id and Value holds text. */
export function pendingCellValue(
  textValue: string | null | undefined,
  rawValue: string | null | undefined,
): string {
  const text = (textValue ?? "").trim();
  const raw = (rawValue ?? "").trim();
  if (text && raw && /^\d+$/.test(text) && !/^\d+$/.test(raw)) {
    return raw;
  }
  if (text) {
    return text;
  }
  return raw;
}

export function formatHistoryDateDisplay(value: unknown): string {
  const normalized = normalizeDisplayValue(value);
  if (!normalized) {
    return "";
  }
  // Already dd-MMM-yyyy
  if (/^\d{2}-[A-Za-z]{3}-\d{4}$/.test(normalized)) {
    return normalized;
  }
  const parsed =
    value instanceof Date
      ? value
      : new Date(normalized.includes("T") ? normalized : normalized.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime()) || parsed.getUTCFullYear() <= 1900) {
    return "";
  }
  const dd = String(parsed.getUTCDate()).padStart(2, "0");
  const mon = MONTH_SHORT[parsed.getUTCMonth()] ?? "Jan";
  const yyyy = parsed.getUTCFullYear();
  return `${dd}-${mon}-${yyyy}`;
}

const DATE_FIELD_HINT =
  /date|dob|doj|wedding|joining|confirmation|effective|contract.?end|last.?used/i;

export function looksLikeDateField(fieldName: string): boolean {
  return DATE_FIELD_HINT.test(fieldName);
}

/**
 * Resolve a single stored value through an id→label map.
 * Supports CSV multi-ids (Language Read/Write/Speak style).
 */
export function resolveMappedValue(
  raw: string,
  map: Map<string, string> | undefined,
): string {
  if (!raw || !map || map.size === 0) {
    return raw;
  }
  if (map.has(raw)) {
    return map.get(raw) ?? raw;
  }
  if (!raw.includes(",")) {
    return raw;
  }
  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return raw;
  }
  const resolved = parts.map((part) => map.get(part) ?? part);
  if (resolved.every((part, index) => part === parts[index])) {
    return raw;
  }
  return resolved.join(" & ");
}

export function resolveValueWithMaps(
  fieldKey: string,
  value: string,
  maps: Map<string, Map<string, string>>,
): string {
  const direct = maps.get(fieldKey);
  if (direct) {
    return resolveMappedValue(value, direct);
  }
  // Case-insensitive field key match (pending FieldName vs DB column).
  const lower = fieldKey.toLowerCase();
  for (const [key, map] of maps) {
    if (key.toLowerCase() === lower) {
      return resolveMappedValue(value, map);
    }
  }
  return value;
}

export function applyLookupMapsToValues(
  values: Record<string, string>,
  maps: Map<string, Map<string, string>>,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    next[key] = resolveValueWithMaps(key, value, maps);
  }
  return next;
}

export function displayHistoryCell(
  fieldName: string,
  value: string,
  maps: Map<string, Map<string, string>>,
): string {
  let next = value;
  if (looksLikeDateField(fieldName)) {
    const formatted = formatHistoryDateDisplay(next);
    if (formatted) {
      next = formatted;
    }
  }
  next = resolveValueWithMaps(fieldName, next, maps);
  return displayOrNotSet(normalizeDisplayValue(next));
}

/** Merge same timestamp+editor+section events (My Details String_agg grouping). */
export function mergeEventsByStampEditor(
  ...batches: import("./types").HistoryChangeEvent[][]
): import("./types").HistoryChangeEvent[] {
  const map = new Map<string, import("./types").HistoryChangeEvent>();
  for (const batch of batches) {
    for (const event of batch) {
      const key = `${event.timeStamp}|${event.editor.id}|${event.editor.name}|${event.section}`;
      const existing = map.get(key);
      if (existing) {
        existing.changes.push(...event.changes);
      } else {
        map.set(key, {
          ...event,
          changes: [...event.changes],
        });
      }
    }
  }
  return Array.from(map.values());
}
