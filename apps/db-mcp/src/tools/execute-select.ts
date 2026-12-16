import {
  executeSelect,
  type DatabaseMcpConfig,
  type ExecuteSelectRequest,
} from '@hrms/database-inspector';

import { jsonToolResult, operationErrorToolResult, type ToolCallback } from '../tool-types.js';

export function createExecuteSelectHandler(config: DatabaseMcpConfig): ToolCallback {
  return async (args) => {
    const request: ExecuteSelectRequest = {
      sql: String(args.sql ?? ''),
      maxRows: typeof args.maxRows === 'number' ? args.maxRows : undefined,
    };

    try {
      return jsonToolResult(await executeSelect(config, request));
    } catch (error) {
      return operationErrorToolResult(config, 'db_execute_select', error);
    }
  };
}
