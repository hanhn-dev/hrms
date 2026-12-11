export function flagOn(value: unknown): boolean {
  if (value === true || value === 1) {
    return true;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toUpperCase();
    return (
      normalized === "Y" ||
      normalized === "YES" ||
      normalized === "TRUE" ||
      normalized === "1"
    );
  }
  return false;
}

export function flagOff(value: unknown): boolean {
  if (value === false || value === 0) {
    return true;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toUpperCase();
    return (
      normalized === "N" ||
      normalized === "NO" ||
      normalized === "FALSE" ||
      normalized === "0"
    );
  }
  return false;
}

export function employeeInactive(value: unknown): boolean {
  if (value == null) {
    return false;
  }
  if (value === false || value === 0) {
    return true;
  }
  const text = String(value).trim().toUpperCase();
  return text !== "" && text !== "Y" && text !== "P" && text !== "TRUE" && text !== "1";
}

export function textOf(value: unknown): string {
  if (value == null) {
    return "";
  }
  return String(value);
}

export function sqlLiteral(value: string): string {
  return `N'${value.replace(/'/g, "''")}'`;
}
