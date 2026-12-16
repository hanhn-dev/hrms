/**
 * Split a comma-separated work-item IDs string into tag values for the form.
 */
export function splitWorkItemIdTags(rawIds: string): string[] {
  return rawIds
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/**
 * Join tag values back into the comma-separated string expected by search criteria.
 */
export function joinWorkItemIdTags(tags: readonly string[]): string {
  return tags
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0)
    .join(", ");
}

/**
 * Merge numeric work-item IDs into an existing comma-separated tags string (deduped, order preserved).
 */
export function mergeWorkItemIdTags(existing: string, ids: readonly number[]): string {
  const seen = new Set(splitWorkItemIdTags(existing));
  const merged = [...seen];
  for (const id of ids) {
    if (!Number.isSafeInteger(id) || id <= 0) {
      continue;
    }
    const tag = String(id);
    if (seen.has(tag)) {
      continue;
    }
    seen.add(tag);
    merged.push(tag);
  }
  return joinWorkItemIdTags(merged);
}
