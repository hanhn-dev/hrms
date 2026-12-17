import type { DatabaseMcpConfig } from '@hrms/database-inspector';
import type { HrmsDbConfig } from '../../../../packages/hrms-db/src/shared/config.ts';

export type ErrorSetupEnvConfig = {
  allowErrorSetup: boolean;
  confirmSecret: string | null;
  /** Expected target label, e.g. DEV. */
  setupTarget: string;
  sourceEnvLabel: string;
  targetEnvLabel: string;
  reproSource: HrmsDbConfig | null;
};

function envFlag(name: string, env: Record<string, string | undefined>): boolean {
  const raw = env[name]?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
}

function buildPartsConfig(input: {
  host?: string;
  database?: string;
  user?: string;
  password?: string;
  port?: string;
  encrypt?: boolean;
  trustServerCertificate?: boolean;
}): HrmsDbConfig | null {
  const server = input.host?.trim();
  const database = input.database?.trim();
  const user = input.user?.trim();
  const password = input.password;
  if (!server || !database || !user || password == null || password === '') {
    return null;
  }
  const portRaw = input.port?.trim();
  const port = portRaw && /^\d+$/.test(portRaw) ? Number(portRaw) : undefined;
  return {
    server,
    database,
    user,
    password,
    ...(port != null ? { port } : {}),
    encrypt: input.encrypt === true,
    trustServerCertificate: input.trustServerCertificate !== false,
  };
}

/**
 * Error-setup settings from process env (DEV MCP only enables writes).
 */
export function loadErrorSetupEnvConfig(
  env: Record<string, string | undefined> = process.env,
): ErrorSetupEnvConfig {
  const connectionString = env.DB_MCP_REPRO_SOURCE_CONNECTION_STRING?.trim();
  const reproSource = connectionString
    ? { connectionString }
    : buildPartsConfig({
        host: env.DB_MCP_REPRO_SOURCE_HOST,
        database: env.DB_MCP_REPRO_SOURCE_DATABASE,
        user: env.DB_MCP_REPRO_SOURCE_USER,
        password: env.DB_MCP_REPRO_SOURCE_PASSWORD,
        port: env.DB_MCP_REPRO_SOURCE_PORT,
        encrypt: env.DB_MCP_REPRO_SOURCE_SSL?.toLowerCase() === 'true',
        trustServerCertificate:
          env.DB_MCP_REPRO_SOURCE_TRUST_SERVER_CERTIFICATE?.toLowerCase() !== 'false',
      });

  return {
    allowErrorSetup: envFlag('DB_MCP_ALLOW_ERROR_SETUP', env),
    confirmSecret: env.DB_MCP_CONFIRM_SECRET?.trim() || null,
    setupTarget: (env.DB_MCP_ERROR_SETUP_TARGET ?? 'DEV').trim().toUpperCase(),
    sourceEnvLabel: (env.DB_MCP_REPRO_SOURCE_LABEL ?? 'REPLICA').trim().toUpperCase(),
    targetEnvLabel: (env.DB_MCP_TARGET_LABEL ?? env.DB_MCP_ERROR_SETUP_TARGET ?? 'DEV')
      .trim()
      .toUpperCase(),
    reproSource,
  };
}

/** Map the primary db-mcp SQL Server config into an @hrms/db config. */
export function hrmsConfigFromMcp(config: DatabaseMcpConfig): HrmsDbConfig {
  if (config.connectionString?.trim()) {
    return { connectionString: config.connectionString.trim() };
  }
  const server = config.host?.trim();
  const database = config.database?.trim();
  const user = config.user?.trim();
  const password = config.password;
  if (!server || !database || !user || password == null) {
    throw new Error(
      'Primary DB_MCP_* connection is incomplete; need host/database/user/password or connection string.',
    );
  }
  return {
    server,
    database,
    user,
    password,
    ...(config.port != null ? { port: config.port } : {}),
    encrypt: config.ssl,
    trustServerCertificate: config.trustServerCertificate,
  };
}

export function assertErrorSetupAllowed(
  mcpConfig: DatabaseMcpConfig,
  setup: ErrorSetupEnvConfig,
): void {
  if (!setup.allowErrorSetup) {
    throw new Error(
      'Error setup writes are disabled. Set DB_MCP_ALLOW_ERROR_SETUP=true on the DEV MCP env only.',
    );
  }
  if (mcpConfig.engine !== 'sqlserver') {
    throw new Error('Error setup requires the SQL Server engine on db-mcp-dev.');
  }
  const databaseName = (mcpConfig.database ?? '').toLowerCase();
  // Soft guard: never treat a Replica connection as the write target.
  if (databaseName.includes('replica')) {
    throw new Error(
      `Refusing error setup against database "${mcpConfig.database}". Use DEV only.`,
    );
  }
  if (setup.setupTarget && setup.targetEnvLabel !== setup.setupTarget) {
    throw new Error(
      `Error setup target label mismatch: expected ${setup.setupTarget}, got ${setup.targetEnvLabel}.`,
    );
  }
  if (!setup.reproSource) {
    throw new Error(
      'Replica source is not configured. Set DB_MCP_REPRO_SOURCE_HOST/DATABASE/USER/PASSWORD (or CONNECTION_STRING).',
    );
  }
  if (!setup.confirmSecret) {
    throw new Error('DB_MCP_CONFIRM_SECRET is required to sign error-setup confirm tokens.');
  }
}
