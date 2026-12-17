import { searchSqlServerStoredProcedureText } from './engines/sqlserver.js';
import type {
  DatabaseEngine,
  DatabaseMcpConfig,
  SearchStoredProcedureTextRequest,
  SearchStoredProcedureTextResult,
} from './types.js';

export async function searchStoredProcedureText(
  config: DatabaseMcpConfig,
  request: SearchStoredProcedureTextRequest,
): Promise<SearchStoredProcedureTextResult> {
  if (config.engine === 'sqlserver') {
    return searchSqlServerStoredProcedureText(config, request);
  }

  return {
    matches: [],
    truncated: false,
    queryScript: '',
    warnings: [
      `Operation db_search_stored_procedure_text is not implemented for ${config.engine as DatabaseEngine}.`,
    ],
  };
}
