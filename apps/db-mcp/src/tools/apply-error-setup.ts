import type { DatabaseMcpConfig } from '@hrms/database-inspector';

import { applyErrorSetup } from '../error-trace/setup.js';
import { jsonToolResult, operationErrorToolResult, type ToolCallback } from '../tool-types.js';

export function createApplyErrorSetupHandler(config: DatabaseMcpConfig): ToolCallback {
  return async (args) => {
    try {
      const result = await applyErrorSetup({
        mcpConfig: config,
        token: String(args.token ?? ''),
      });
      return jsonToolResult({ ok: true, ...result });
    } catch (error) {
      return operationErrorToolResult(config, 'db_apply_error_setup', error);
    }
  };
}
