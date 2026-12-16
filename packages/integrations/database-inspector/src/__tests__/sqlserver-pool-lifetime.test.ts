import { describe, expect, it, vi } from 'vitest';

const pools = vi.hoisted(() => [] as Array<{ closed: boolean; finishedQueries: number }>);

vi.mock('mssql', () => {
  const script = 'CREATE PROCEDURE dbo.SP_Example AS SELECT 1;';

  class FakeConnectionPool {
    state = { closed: false, finishedQueries: 0 };

    constructor() {
      pools.push(this.state);
    }

    async connect(): Promise<FakeConnectionPool> {
      return this;
    }

    async close(): Promise<void> {
      this.state.closed = true;
    }

    request() {
      const state = this.state;
      return {
        input: () => undefined,
        query: async (statement: string) => {
          await new Promise((resolve) => setTimeout(resolve, 5));
          if (state.closed) {
            throw new Error('Connection not yet open.');
          }
          state.finishedQueries += 1;
          if (statement.includes('SELECT TOP 1 o.type')) {
            return { recordset: [{ object_type: 'P' }] };
          }
          if (statement.includes('OBJECT_DEFINITION')) {
            return {
              recordset: [
                {
                  definition: script,
                  module_definition: script,
                  is_encrypted: 0,
                  has_view_definition: 1,
                  has_sql_module: 1,
                },
              ],
            };
          }
          return { recordset: [] };
        },
      };
    }
  }

  return { default: { ConnectionPool: FakeConnectionPool, NVarChar: 'nvarchar' } };
});

const { getStoredProcedureDependencies, getStoredProcedureScript } = await import('../procedures.js');

const config = {
  engine: 'sqlserver' as const,
  connectionString: undefined,
  host: 'localhost',
  port: 1433,
  database: 'HRMS',
  user: 'reader',
  password: 'secret',
  schema: undefined,
  ssl: false,
  trustServerCertificate: true,
  sqlitePath: undefined,
  allowExecute: true,
};

describe('SQL Server procedure reads', () => {
  it('keeps the pool open until the script queries finish', async () => {
    const insight = await getStoredProcedureScript(config, { schema: 'dbo', name: 'SP_Example' });

    expect(insight.script).toBe('CREATE PROCEDURE dbo.SP_Example AS SELECT 1;');
    expect(insight.scriptUnavailableReason).toBeNull();
    const pool = pools.at(-1);
    expect(pool?.closed).toBe(true);
    expect(pool?.finishedQueries).toBe(3);
  });

  it('keeps the pool open until the dependency queries finish', async () => {
    const insight = await getStoredProcedureDependencies(config, {
      schema: 'dbo',
      name: 'SP_Example',
      includeDependents: true,
    });

    expect(insight.dependencies).toEqual([]);
    expect(insight.dependents).toEqual([]);
    expect(pools.at(-1)?.finishedQueries).toBe(4);
  });
});
