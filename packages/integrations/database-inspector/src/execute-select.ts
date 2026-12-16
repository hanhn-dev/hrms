import { executeSqliteSelect } from './engines/sqlite.js';
import { executeSqlServerSelect } from './engines/sqlserver.js';
import type {
  DatabaseEngine,
  DatabaseMcpConfig,
  ExecuteSelectRequest,
  ExecuteSelectResult,
} from './types.js';

export async function executeSelect(
  config: DatabaseMcpConfig,
  request: ExecuteSelectRequest,
): Promise<ExecuteSelectResult> {
  if (config.engine === 'sqlserver') {
    return executeSqlServerSelect(config, request);
  }

  if (config.engine === 'sqlite') {
    return executeSqliteSelect(config, request);
  }

  throw unsupportedSelectEngine(config.engine);
}

function unsupportedSelectEngine(engine: DatabaseEngine): Error {
  return new Error(`Operation db_execute_select is not implemented for ${engine}.`);
}
