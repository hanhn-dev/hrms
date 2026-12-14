import { Prisma } from "../../generated/prisma/client";
import { sqlIdent } from "../../employee/history/sql";
import type { HrmsDb } from "../../shared/client";
import { resolveEmployee } from "../../shared/employee";
import {
  likeContains,
  pageQuery,
  searchText,
  totalCountOf,
  type PageResult,
} from "../../shared/page";
import {
  assertFeatureTableName,
  displayFeatureCell,
  featureFilterPlan,
  isFeatureSqlIdent,
  isSearchableType,
  isSecretColumn,
  mayContainEncrypted,
  orderColumnOf,
} from "./columns";

export type FeatureTableColumn = {
  name: string;
  typeName: string;
  identity: boolean;
  primaryKey: boolean;
};

export type FeatureStatusCount = {
  value: string;
  count: number;
};

export type FeatureTableRead = {
  found: boolean;
  message: string | null;
  schema: string;
  name: string;
  kind: "table" | "view" | "synonym" | null;
  columns: string[];
  hiddenSecretCount: number;
  rows: Array<Record<string, string | number | boolean | null>>;
  totalCount: number;
  page: number;
  pageSize: number;
  employerFiltered: boolean;
  employeeFiltered: boolean;
  hasEmployeeColumn: boolean;
  sharedMaster: boolean;
  employeeMissing: boolean;
  statusColumn: string | null;
  statusCounts: FeatureStatusCount[];
  mayContainEncrypted: boolean;
  orderColumn: string | null;
};

export type FeatureTableInput = {
  employerId: number;
  table: string;
  employmentNumber?: string | null;
  page?: number;
  pageSize?: number;
  search?: string | null;
};

type ObjectRow = {
  SchemaName: string;
  ObjectName: string;
  ObjectType: string;
  ObjectId: number;
};

type DescribeRow = {
  ColumnName: string | null;
  TypeName: string | null;
  IsIdentity: number | boolean | bigint | null;
  ErrorNumber: number | null;
};

type SysColumnRow = {
  ColumnName: string;
  TypeName: string;
  IsIdentity: number | boolean | bigint | null;
};

type SynonymRow = {
  BaseName: string;
};

type ObjectIdRow = {
  ObjectId: number | null;
};

type PkRow = {
  ColumnName: string;
};

function emptyRead(
  input: FeatureTableInput,
  message: string,
  extra?: Partial<FeatureTableRead>,
): FeatureTableRead {
  const paging = pageQuery(input.page, input.pageSize);
  return {
    found: false,
    message,
    schema: "dbo",
    name: input.table,
    kind: null,
    columns: [],
    hiddenSecretCount: 0,
    rows: [],
    totalCount: 0,
    page: paging.page,
    pageSize: paging.pageSize,
    employerFiltered: false,
    employeeFiltered: false,
    hasEmployeeColumn: false,
    sharedMaster: false,
    employeeMissing: false,
    statusColumn: null,
    statusCounts: [],
    mayContainEncrypted: false,
    orderColumn: null,
    ...extra,
  };
}

function kindOf(type: string): FeatureTableRead["kind"] {
  const value = type.trim().toUpperCase();
  if (value === "U") return "table";
  if (value === "V") return "view";
  if (value === "SN") return "synonym";
  return null;
}

function asFlag(value: number | boolean | bigint | null | undefined): boolean {
  return value === true || value === 1 || value === 1n;
}

function parseEmployerScope(value: number): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error("Employer id is invalid.");
  }
  return value;
}

async function findObject(db: HrmsDb, name: string): Promise<ObjectRow | null> {
  const rows = await db.$queryRaw<ObjectRow[]>`
    SELECT TOP (1)
        Schemas.name AS SchemaName,
        Objects.name AS ObjectName,
        Objects.type AS ObjectType,
        Objects.object_id AS ObjectId
    FROM sys.objects AS Objects
    INNER JOIN sys.schemas AS Schemas
        ON Schemas.schema_id = Objects.schema_id
    WHERE Objects.name = ${name}
        AND Objects.type IN (N'U', N'V', N'SN')
    ORDER BY CASE WHEN Schemas.name = N'dbo' THEN 0 ELSE 1 END, Schemas.name
  `;
  return rows[0] ?? null;
}

function mapColumns(
  rows: Array<{
    name: string;
    typeName: string;
    identity: boolean;
  }>,
): FeatureTableColumn[] {
  return rows
    .filter((row) => isFeatureSqlIdent(row.name))
    .map((row) => ({
      name: row.name,
      typeName: row.typeName,
      identity: row.identity,
      primaryKey: false,
    }));
}

async function columnsFromObjectId(
  db: HrmsDb,
  objectId: number,
): Promise<FeatureTableColumn[]> {
  const rows = await db.$queryRaw<SysColumnRow[]>`
    SELECT
        Columns.name AS ColumnName,
        Types.name AS TypeName,
        CAST(Columns.is_identity AS int) AS IsIdentity
    FROM sys.columns AS Columns
    INNER JOIN sys.types AS Types
        ON Types.user_type_id = Columns.user_type_id
    WHERE Columns.object_id = ${objectId}
    ORDER BY Columns.column_id
  `;
  return mapColumns(
    rows.map((row) => ({
      name: row.ColumnName,
      typeName: row.TypeName,
      identity: asFlag(row.IsIdentity),
    })),
  );
}

async function synonymTargetId(db: HrmsDb, objectId: number): Promise<number | null> {
  const synonyms = await db.$queryRaw<SynonymRow[]>`
    SELECT base_object_name AS BaseName
    FROM sys.synonyms
    WHERE object_id = ${objectId}
  `;
  const base = synonyms[0]?.BaseName?.trim();
  if (!base) {
    return null;
  }
  const ids = await db.$queryRaw<ObjectIdRow[]>`
    SELECT OBJECT_ID(${base}) AS ObjectId
  `;
  const resolved = ids[0]?.ObjectId;
  return resolved == null ? null : Number(resolved);
}

async function describeColumns(
  db: HrmsDb,
  schema: string,
  name: string,
): Promise<FeatureTableColumn[] | null> {
  if (!isFeatureSqlIdent(schema) || !isFeatureSqlIdent(name)) {
    return null;
  }
  const describeSql = `SELECT * FROM [${schema}].[${name}]`;
  const rows = await db.$queryRaw<DescribeRow[]>`
    SELECT
        described.name AS ColumnName,
        described.system_type_name AS TypeName,
        CAST(described.is_identity_column AS int) AS IsIdentity,
        described.error_number AS ErrorNumber
    FROM sys.dm_exec_describe_first_result_set(${describeSql}, NULL, 0) AS described
  `;
  if (rows.some((row) => row.ErrorNumber != null)) {
    return null;
  }
  return mapColumns(
    rows
      .filter((row) => row.ColumnName)
      .map((row) => ({
        name: row.ColumnName!,
        typeName: row.TypeName ?? "",
        identity: asFlag(row.IsIdentity),
      })),
  );
}

async function loadColumns(
  db: HrmsDb,
  object: ObjectRow,
): Promise<{ columns: FeatureTableColumn[] | null; keyObjectId: number }> {
  const kind = kindOf(object.ObjectType);
  let keyObjectId = object.ObjectId;
  if (kind === "synonym") {
    const targetId = await synonymTargetId(db, object.ObjectId);
    if (targetId != null) {
      keyObjectId = targetId;
      const columns = await columnsFromObjectId(db, targetId);
      if (columns.length > 0) {
        return { columns, keyObjectId };
      }
    }
    return {
      columns: await describeColumns(db, object.SchemaName, object.ObjectName),
      keyObjectId,
    };
  }
  const columns = await columnsFromObjectId(db, object.ObjectId);
  if (columns.length > 0) {
    return { columns, keyObjectId };
  }
  return {
    columns: await describeColumns(db, object.SchemaName, object.ObjectName),
    keyObjectId,
  };
}

async function primaryKeyColumns(
  db: HrmsDb,
  objectId: number,
): Promise<Set<string>> {
  const rows = await db.$queryRaw<PkRow[]>`
    SELECT Columns.name AS ColumnName
    FROM sys.indexes AS Indexes
    INNER JOIN sys.index_columns AS IndexColumns
        ON IndexColumns.object_id = Indexes.object_id
        AND IndexColumns.index_id = Indexes.index_id
    INNER JOIN sys.columns AS Columns
        ON Columns.object_id = IndexColumns.object_id
        AND Columns.column_id = IndexColumns.column_id
    WHERE Indexes.object_id = ${objectId}
        AND Indexes.is_primary_key = 1
  `;
  return new Set(rows.map((row) => row.ColumnName.toLowerCase()));
}

function qualified(schema: string, name: string): Prisma.Sql {
  return Prisma.raw(`[${schema}].[${name}]`);
}

function whereClause(input: {
  employerColumn: string | null;
  employerId: number;
  employeeColumn: string | null;
  employeeId: number | null;
  search: string | null;
  searchColumns: string[];
}): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (input.employerColumn) {
    parts.push(Prisma.sql`${sqlIdent(input.employerColumn)} = ${input.employerId}`);
  }
  if (input.employeeColumn && input.employeeId != null) {
    parts.push(Prisma.sql`${sqlIdent(input.employeeColumn)} = ${input.employeeId}`);
  }
  if (input.search && input.searchColumns.length > 0) {
    const pattern = likeContains(input.search);
    const likes = input.searchColumns.map(
      (column) =>
        Prisma.sql`CONVERT(nvarchar(200), ${sqlIdent(column)}) LIKE ${pattern}`,
    );
    parts.push(Prisma.sql`(${Prisma.join(likes, " OR ")})`);
  }
  if (parts.length === 0) {
    return Prisma.empty;
  }
  return Prisma.sql`WHERE ${Prisma.join(parts, " AND ")}`;
}

function serializeFeatureRow(
  row: Record<string, unknown>,
  columns: readonly string[],
): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const column of columns) {
    const value = displayFeatureCell(row[column]);
    out[column] =
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value == null
        ? value
        : String(value);
  }
  return out;
}

export async function readFeatureTable(
  db: HrmsDb,
  input: FeatureTableInput,
): Promise<FeatureTableRead> {
  const employerId = parseEmployerScope(input.employerId);
  let table: string;
  try {
    table = assertFeatureTableName(input.table);
  } catch {
    return emptyRead(input, "Table name is not a simple identifier.");
  }

  const object = await findObject(db, table);
  if (!object || !isFeatureSqlIdent(object.SchemaName) || !isFeatureSqlIdent(object.ObjectName)) {
    return emptyRead(
      { ...input, table },
      `${table} was not found in this database.`,
    );
  }

  let columns: FeatureTableColumn[] | null;
  let keyObjectId = object.ObjectId;
  try {
    const loaded = await loadColumns(db, object);
    columns = loaded.columns;
    keyObjectId = loaded.keyObjectId;
  } catch (error) {
    const message = error instanceof Error ? error.message : "The table could not be read.";
    return emptyRead({ ...input, table }, message, {
      schema: object.SchemaName,
      name: object.ObjectName,
      kind: kindOf(object.ObjectType),
    });
  }
  if (!columns || columns.length === 0) {
    return emptyRead(
      { ...input, table },
      `${object.ObjectName} could not be read. The synonym target may be unavailable.`,
      {
        schema: object.SchemaName,
        name: object.ObjectName,
        kind: kindOf(object.ObjectType),
      },
    );
  }

  const keys = await primaryKeyColumns(db, keyObjectId);
  columns = columns.map((column) => ({
    ...column,
    primaryKey: keys.has(column.name.toLowerCase()),
  }));

  const visible = columns.filter((column) => !isSecretColumn(column.name));
  const hiddenSecretCount = columns.length - visible.length;
  const plan = featureFilterPlan(columns.map((column) => column.name));
  const employerColumn = plan.employerColumn;
  const employeeColumn = plan.employeeColumn;
  const statusColumn = featureFilterPlan(visible.map((column) => column.name)).statusColumn;
  const orderColumn = orderColumnOf(visible.length > 0 ? visible : columns);
  const paging = pageQuery(input.page, input.pageSize);
  const search = searchText(input.search);

  let employeeId: number | null = null;
  let employeeMissing = false;
  const employmentNumber = input.employmentNumber?.trim() || null;
  if (employmentNumber) {
    let employee = null;
    try {
      employee = await resolveEmployee(db, employerId, employmentNumber);
    } catch {
      employee = null;
    }
    if (!employee) {
      employeeMissing = true;
    } else {
      employeeId = employee.employeeId;
    }
  }

  const employeeFiltered =
    Boolean(employmentNumber) && employeeColumn != null && employeeId != null;
  if (employmentNumber && employeeMissing) {
    return {
      ...emptyRead({ ...input, table }, `Employee ${employmentNumber} was not found for this employer.`),
      found: true,
      schema: object.SchemaName,
      name: object.ObjectName,
      kind: kindOf(object.ObjectType),
      columns: visible.map((column) => column.name),
      hiddenSecretCount,
      employeeMissing: true,
      hasEmployeeColumn: employeeColumn != null,
      sharedMaster: plan.sharedMaster,
      statusColumn,
      mayContainEncrypted: mayContainEncrypted(columns),
      orderColumn,
    };
  }

  const filter = whereClause({
    employerColumn,
    employerId,
    employeeColumn: employeeFiltered ? employeeColumn : null,
    employeeId: employeeFiltered ? employeeId : null,
    search,
    searchColumns: visible
      .filter((column) => isSearchableType(column.typeName))
      .slice(0, 24)
      .map((column) => column.name),
  });

  const selectColumns =
    visible.length > 0
      ? Prisma.join(visible.map((column) => sqlIdent(column.name)))
      : Prisma.raw("1 AS FeatureDeskEmpty");
  const orderSql = orderColumn
    ? Prisma.sql`ORDER BY ${sqlIdent(orderColumn)} DESC`
    : Prisma.sql`ORDER BY (SELECT NULL)`;

  try {
    const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
      SELECT
          ${selectColumns},
          COUNT(*) OVER() AS FeatureDeskTotal
      FROM ${qualified(object.SchemaName, object.ObjectName)}
      ${filter}
      ${orderSql}
      OFFSET ${paging.offset} ROWS FETCH NEXT ${paging.pageSize} ROWS ONLY
    `;

    let totalCount = totalCountOf(
      rows[0]?.FeatureDeskTotal as number | bigint | null | undefined,
    );
    if (rows.length === 0) {
      const counts = await db.$queryRaw<Array<{ TotalCount: number | bigint }>>`
        SELECT COUNT(*) AS TotalCount
        FROM ${qualified(object.SchemaName, object.ObjectName)}
        ${filter}
      `;
      totalCount = totalCountOf(counts[0]?.TotalCount);
    }

    let statusCounts: FeatureStatusCount[] = [];
    if (statusColumn) {
      const grouped = await db.$queryRaw<
        Array<{ StatusValue: string | null; StatusCount: number | bigint }>
      >`
        SELECT TOP (20)
            CONVERT(nvarchar(100), ${sqlIdent(statusColumn)}) AS StatusValue,
            COUNT(*) AS StatusCount
        FROM ${qualified(object.SchemaName, object.ObjectName)}
        ${filter}
        GROUP BY CONVERT(nvarchar(100), ${sqlIdent(statusColumn)})
        ORDER BY COUNT(*) DESC
      `;
      statusCounts = grouped.map((row) => ({
        value: row.StatusValue?.trim() || "—",
        count: totalCountOf(row.StatusCount),
      }));
    }

    const names = visible.map((column) => column.name);
    return {
      found: true,
      message: null,
      schema: object.SchemaName,
      name: object.ObjectName,
      kind: kindOf(object.ObjectType),
      columns: names,
      hiddenSecretCount,
      rows: rows.map((row) => serializeFeatureRow(row, names)),
      totalCount,
      page: paging.page,
      pageSize: paging.pageSize,
      employerFiltered: employerColumn != null,
      employeeFiltered,
      hasEmployeeColumn: employeeColumn != null,
      sharedMaster: plan.sharedMaster,
      employeeMissing: false,
      statusColumn,
      statusCounts,
      mayContainEncrypted: mayContainEncrypted(columns),
      orderColumn,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "The table could not be read.";
    return emptyRead({ ...input, table }, message, {
      schema: object.SchemaName,
      name: object.ObjectName,
      kind: kindOf(object.ObjectType),
    });
  }
}

export type { PageResult };
