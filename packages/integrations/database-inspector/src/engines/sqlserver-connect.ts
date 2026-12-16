import type { DatabaseMcpConfig } from '../types.js';

export type SqlServerHostParts = {
  readonly server: string;
  readonly instanceName: string | undefined;
};

export type SqlServerConnectionConfig = {
  readonly server: string;
  readonly port?: number;
  readonly database: string;
  readonly user: string;
  readonly password: string;
  readonly options: {
    readonly encrypt: boolean;
    readonly trustServerCertificate: boolean;
    readonly instanceName?: string;
  };
};

/**
 * Split `SERVER\\INSTANCE` into server + instanceName.
 * Bare hosts and malformed separators return the original host as server.
 */
export function parseSqlServerHost(host: string): SqlServerHostParts {
  const separator = host.indexOf('\\');
  if (separator < 0) {
    return { server: host, instanceName: undefined };
  }

  const server = host.slice(0, separator).trim();
  const instanceName = host.slice(separator + 1).trim();
  if (!server || !instanceName) {
    return { server: host, instanceName: undefined };
  }

  return { server, instanceName };
}

/**
 * Build mssql ConnectionPool config from DatabaseMcpConfig fields.
 * Named instances omit the default port 1433 unless DB_MCP_PORT is set.
 */
export function buildSqlServerConnectionConfig(config: DatabaseMcpConfig): SqlServerConnectionConfig {
  const host = requireString(config.host, 'DB_MCP_HOST');
  const { server, instanceName } = parseSqlServerHost(host);

  const options: SqlServerConnectionConfig['options'] = {
    encrypt: config.ssl,
    trustServerCertificate: config.trustServerCertificate,
    ...(instanceName ? { instanceName } : {}),
  };

  const result: SqlServerConnectionConfig = {
    server,
    database: requireString(config.database, 'DB_MCP_DATABASE'),
    user: requireString(config.user, 'DB_MCP_USER'),
    password: requireString(config.password, 'DB_MCP_PASSWORD'),
    options,
  };

  if (config.port != null) {
    return { ...result, port: config.port };
  }

  if (!instanceName) {
    return { ...result, port: 1433 };
  }

  return result;
}

function requireString(value: string | undefined, name: string): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`${name} is required.`);
  }
  return trimmed;
}
