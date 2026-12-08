/** `TEmployerDetails.IsActive` arrives as a bit, a number, or a Y/1 string. */
export function isActiveFlag(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "Y" || value === "true";
}

/** Up to two capital letters from the first two words. Empty names give "?". */
export function employerInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word !== "");
  const letters = words.slice(0, 2).map((word) => word[0]!.toUpperCase());
  return letters.length === 0 ? "?" : letters.join("");
}

/** Stable index into a palette so an employer keeps its colour. */
export function paletteIndex(id: number, size: number): number {
  if (size <= 0) {
    return 0;
  }
  return Math.abs(Math.trunc(id)) % size;
}

export function pageCount(total: number, pageSize: number): number {
  if (total <= 0 || pageSize <= 0) {
    return 1;
  }
  return Math.ceil(total / pageSize);
}

/** "26–50 of 245". */
export function rangeLabel(page: number, pageSize: number, total: number): string {
  if (total <= 0) {
    return "0 employers";
  }
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return `${start}–${end} of ${total}`;
}
