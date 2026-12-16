import { describe, expect, it } from 'vitest';

import {
  buildSqlServerConnectionConfig,
  parseSqlServerHost,
} from '../engines/sqlserver-connect.js';
import type { DatabaseMcpConfig } from '../types.js';

function baseConfig(overrides: Partial<DatabaseMcpConfig> = {}): DatabaseMcpConfig {
  return {
    engine: 'sqlserver',
    connectionString: undefined,
    host: 'localhost',
    port: undefined,
    database: 'HRM_DEV',
    user: 'sa',
    password: 'secret',
    schema: 'dbo',
    ssl: false,
    trustServerCertificate: true,
    sqlitePath: undefined,
    allowExecute: false,
    ...overrides,
  };
}

describe('parseSqlServerHost', () => {
  it('returns a bare host without an instance', () => {
    expect(parseSqlServerHost('IN-SVR-DBDEVHRM')).toEqual({
      server: 'IN-SVR-DBDEVHRM',
      instanceName: undefined,
    });
  });

  it('splits SERVER\\INSTANCE', () => {
    expect(parseSqlServerHost('IN-SVR-561\\MSSQLSERVER2017')).toEqual({
      server: 'IN-SVR-561',
      instanceName: 'MSSQLSERVER2017',
    });
  });

  it('keeps a trailing separator as a bare host', () => {
    expect(parseSqlServerHost('IN-SVR-561\\')).toEqual({
      server: 'IN-SVR-561\\',
      instanceName: undefined,
    });
  });
});

describe('buildSqlServerConnectionConfig', () => {
  it('defaults port 1433 when there is no named instance', () => {
    expect(buildSqlServerConnectionConfig(baseConfig())).toEqual({
      server: 'localhost',
      port: 1433,
      database: 'HRM_DEV',
      user: 'sa',
      password: 'secret',
      options: {
        encrypt: false,
        trustServerCertificate: true,
      },
    });
  });

  it('omits port for a named instance unless DB_MCP_PORT is set', () => {
    expect(
      buildSqlServerConnectionConfig(
        baseConfig({ host: 'IN-SVR-561\\MSSQLSERVER2017' }),
      ),
    ).toEqual({
      server: 'IN-SVR-561',
      database: 'HRM_DEV',
      user: 'sa',
      password: 'secret',
      options: {
        encrypt: false,
        trustServerCertificate: true,
        instanceName: 'MSSQLSERVER2017',
      },
    });
  });

  it('keeps an explicit port alongside a named instance', () => {
    const config = buildSqlServerConnectionConfig(
      baseConfig({ host: 'IN-SVR-561\\MSSQLSERVER2017', port: 1433 }),
    );

    expect(config.port).toBe(1433);
    expect(config.options.instanceName).toBe('MSSQLSERVER2017');
  });
});
