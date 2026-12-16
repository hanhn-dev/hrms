/**
 * Match a select query against a display name and/or full path.
 * Unique sprint labels omit the path, so path must stay searchable.
 */
export function matchesNameOrPath(query: string, name: string, path: string): boolean {
  const q = query.trim().toLowerCase();
  if (q.length === 0) {
    return true;
  }
  return name.toLowerCase().includes(q) || path.toLowerCase().includes(q);
}

/** Ant Design Select filterOption that searches label and value (path). */
export function pathAwareFilterOption(
  input: string,
  option?: { label?: React.ReactNode; value?: unknown },
): boolean {
  const label =
    typeof option?.label === "string" || typeof option?.label === "number"
      ? String(option.label)
      : "";
  const value =
    typeof option?.value === "string" || typeof option?.value === "number"
      ? String(option.value)
      : "";
  return matchesNameOrPath(input, label, value);
}
