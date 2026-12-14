const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function isFeatureSqlIdent(value: string): boolean {
  return IDENT.test(value) && value.length <= 128;
}

export function assertFeatureTableName(value: string): string {
  const trimmed = value.trim();
  if (!isFeatureSqlIdent(trimmed)) {
    throw new Error("Table name is not a simple identifier.");
  }
  return trimmed;
}

export function isSecretColumn(name: string): boolean {
  return /(password|passwd|pwd|hash|salt|token|secret|otp)/i.test(name);
}

export function isEmployerColumn(name: string): boolean {
  return name.toLowerCase() === "employerid";
}

const EMPLOYEE_COLUMNS = [
  "employeeid",
  "empid",
  "emp_id",
  "employee_id",
  "submittedfor",
];

export function employeeColumnOf(names: readonly string[]): string | null {
  for (const key of EMPLOYEE_COLUMNS) {
    const match = names.find((name) => name.toLowerCase() === key);
    if (match) {
      return match;
    }
  }
  return (
    names.find(
      (name) =>
        /employeeid$/i.test(name) && !isSecretColumn(name) && isFeatureSqlIdent(name),
    ) ?? null
  );
}

const STATUS_COLUMNS = [
  "approvestatus",
  "requeststatus",
  "status",
  "requeststatusid",
  "statusid",
];

export function statusColumnOf(names: readonly string[]): string | null {
  for (const key of STATUS_COLUMNS) {
    const match = names.find((name) => name.toLowerCase() === key);
    if (match) {
      return match;
    }
  }
  return (
    names.find((name) => /status$/i.test(name) && isFeatureSqlIdent(name)) ??
    names.find((name) => /status/i.test(name) && isFeatureSqlIdent(name)) ??
    null
  );
}

export function mayContainEncrypted(
  columns: ReadonlyArray<{ name: string; typeName: string }>,
): boolean {
  return columns.some((column) => {
    const type = column.typeName.toLowerCase();
    const name = column.name.toLowerCase();
    return (
      type.includes("binary") ||
      /encrypt|cipher|accountno|accountnumber|bankaccount/.test(name)
    );
  });
}

export function featureFilterPlan(names: readonly string[]): {
  employerColumn: string | null;
  employeeColumn: string | null;
  statusColumn: string | null;
  sharedMaster: boolean;
} {
  const employerColumn = names.find((name) => isEmployerColumn(name)) ?? null;
  const employeeColumn = employeeColumnOf(names);
  return {
    employerColumn,
    employeeColumn,
    statusColumn: statusColumnOf(names),
    sharedMaster: employerColumn == null && employeeColumn == null,
  };
}

export function isSearchableType(typeName: string): boolean {
  return !/(binary|image|xml|geography|geometry|hierarchyid|sql_variant)/i.test(
    typeName,
  );
}

export function orderColumnOf(
  columns: ReadonlyArray<{
    name: string;
    identity: boolean;
    primaryKey: boolean;
  }>,
): string | null {
  const identity = columns.find(
    (column) => column.identity && isFeatureSqlIdent(column.name),
  );
  if (identity) {
    return identity.name;
  }
  const primary = columns.find(
    (column) => column.primaryKey && isFeatureSqlIdent(column.name),
  );
  if (primary) {
    return primary.name;
  }
  const first = columns.find((column) => isFeatureSqlIdent(column.name));
  return first?.name ?? null;
}

export const FEATURE_CELL_LIMIT = 240;

export function displayFeatureCell(value: unknown): string | number | boolean | null {
  if (value == null) {
    return null;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    return value.length > FEATURE_CELL_LIMIT
      ? `${value.slice(0, FEATURE_CELL_LIMIT)}…`
      : value;
  }
  if (
    typeof value === "object" &&
    value !== null &&
    Object.prototype.toString.call(value) === "[object Decimal]"
  ) {
    return String(value);
  }
  if (typeof value === "object" && value !== null && "byteLength" in value) {
    const length = (value as { byteLength: number }).byteLength;
    return `[binary ${length} bytes]`;
  }
  const text = String(value);
  return text.length > FEATURE_CELL_LIMIT
    ? `${text.slice(0, FEATURE_CELL_LIMIT)}…`
    : text;
}
