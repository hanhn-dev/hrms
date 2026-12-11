function distanceLimit(length: number): number {
  if (length >= 6) {
    return 2;
  }
  if (length >= 4) {
    return 1;
  }
  return 0;
}

/** True when two strings are within `max` edits, including adjacent swaps. */
export function editDistanceAtMost(left: string, right: string, max: number): boolean {
  if (left === right) {
    return true;
  }
  if (max <= 0 || Math.abs(left.length - right.length) > max) {
    return false;
  }

  const rows = left.length + 1;
  const cols = right.length + 1;
  const grid: number[][] = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) {
    grid[i]![0] = i;
  }
  for (let j = 0; j < cols; j += 1) {
    grid[0]![j] = j;
  }

  for (let i = 1; i < rows; i += 1) {
    let rowMin = max + 1;
    for (let j = 1; j < cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      let value = Math.min(
        grid[i - 1]![j]! + 1,
        grid[i]![j - 1]! + 1,
        grid[i - 1]![j - 1]! + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        left[i - 1] === right[j - 2] &&
        left[i - 2] === right[j - 1]
      ) {
        value = Math.min(value, grid[i - 2]![j - 2]! + 1);
      }
      grid[i]![j] = value;
      if (value < rowMin) {
        rowMin = value;
      }
    }
    if (rowMin > max) {
      return false;
    }
  }
  return grid[left.length]![right.length]! <= max;
}

/** Substring match, or a close spelling of the whole value or one of its words. */
export function fuzzyTextMatch(query: string, candidate: string): boolean {
  const needle = query.trim().toLowerCase();
  const value = candidate.trim().toLowerCase();
  if (needle.length < 2 || value === "") {
    return false;
  }
  if (value.includes(needle) || needle.includes(value)) {
    return true;
  }
  const limit = distanceLimit(needle.length);
  if (limit === 0) {
    return false;
  }
  if (editDistanceAtMost(needle, value, limit)) {
    return true;
  }
  return value.split(/[^a-z0-9]+/).some((word) => {
    if (word.length < 3) {
      return false;
    }
    return editDistanceAtMost(needle, word, limit);
  });
}
