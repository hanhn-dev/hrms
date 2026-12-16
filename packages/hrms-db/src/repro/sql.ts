import { Prisma } from "../generated/prisma/client";
import type { HrmsDb } from "../shared/client";
import type { ReproScalar } from "./types";

const SQL_IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Tables the repro engine may write. Keep narrow. */
export const REPRO_WRITABLE_TABLES = new Set([
  "TEmployee",
  "TEmployeeInfo",
  "TUsers",
  "TUserEmployee",
  "tLeaveBalance",
  "TCustomerSettings",
  "TRolePagesMapping",
  "TRollWisePageAccess",
  "TMyDetailsChangeRequests",
  "TRequestWorkflows",
  "TEmployeeDetail_Upload",
  "TEmployeeDetail_Fields",
  "TResignationDetails",
]);

export function sqlIdent(name: string): Prisma.Sql {
  if (!SQL_IDENT.test(name)) {
    throw new Error(`Refusing to use identifier ${name}.`);
  }
  return Prisma.raw(`[${name}]`);
}

export function assertWritableTable(table: string): string {
  if (!REPRO_WRITABLE_TABLES.has(table)) {
    throw new Error(`Table ${table} is not allowed for repro writes.`);
  }
  return table;
}

export function scalarToSql(value: ReproScalar): Prisma.Sql {
  if (value === null) {
    return Prisma.sql`NULL`;
  }
  if (typeof value === "boolean") {
    return Prisma.sql`${value ? 1 : 0}`;
  }
  if (typeof value === "number") {
    return Prisma.sql`${value}`;
  }
  return Prisma.sql`${value}`;
}

export function whereFromNaturalKey(
  naturalKey: Record<string, ReproScalar>,
): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  for (const [column, value] of Object.entries(naturalKey)) {
    const col = sqlIdent(column);
    if (value === null) {
      parts.push(Prisma.sql`${col} IS NULL`);
    } else {
      parts.push(Prisma.sql`${col} = ${scalarToSql(value)}`);
    }
  }
  if (parts.length === 0) {
    throw new Error("Natural key is empty.");
  }
  return Prisma.join(parts, " AND ");
}

export async function findRowByNaturalKey(
  db: HrmsDb,
  table: string,
  naturalKey: Record<string, ReproScalar>,
  columns: string[],
): Promise<Record<string, ReproScalar> | null> {
  assertWritableTable(table);
  const selectList =
    columns.length === 0
      ? Prisma.sql`*`
      : Prisma.join(
          columns.map((column) => sqlIdent(column)),
          ", ",
        );
  const where = whereFromNaturalKey(naturalKey);
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (1) ${selectList}
    FROM dbo.${sqlIdent(table)}
    WHERE ${where}
  `;
  const row = rows[0];
  if (!row) {
    return null;
  }
  const out: Record<string, ReproScalar> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = normalizeScalar(value);
  }
  return out;
}

export function normalizeScalar(value: unknown): ReproScalar {
  if (value == null) {
    return null;
  }
  if (typeof value === "boolean" || typeof value === "number" || typeof value === "string") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "bigint") {
    return Number(value);
  }
  return String(value);
}

export function valuesEqual(left: ReproScalar, right: ReproScalar): boolean {
  if (left === right) {
    return true;
  }
  if (left == null && right == null) {
    return true;
  }
  if (typeof left === "boolean" || typeof right === "boolean") {
    return Boolean(left) === Boolean(right);
  }
  return String(left) === String(right);
}
