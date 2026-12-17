import type { DatabaseMcpConfig } from '@hrms/database-inspector';

import { previewErrorSetup, type ErrorTraceSetupHitInput } from '../error-trace/setup.js';
import { jsonToolResult, operationErrorToolResult, type ToolCallback } from '../tool-types.js';

function asNullableString(value: unknown): string | null {
  if (value == null) {
    return null;
  }
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

export function createPreviewErrorSetupHandler(config: DatabaseMcpConfig): ToolCallback {
  return async (args) => {
    try {
      const hitRaw = (args.hit ?? {}) as Record<string, unknown>;
      const hit: ErrorTraceSetupHitInput = {
        message: String(hitRaw.message ?? ''),
        path: String(hitRaw.path ?? ''),
        featureHint: asNullableString(hitRaw.featureHint),
        procedureName: asNullableString(hitRaw.procedureName),
        functionName: asNullableString(hitRaw.functionName),
        conditionSummary: String(hitRaw.conditionSummary ?? ''),
        conditionExcerpt: asNullableString(hitRaw.conditionExcerpt),
        tables: Array.isArray(hitRaw.tables)
          ? hitRaw.tables.map((item) => String(item))
          : null,
        layer: asNullableString(hitRaw.layer),
      };

      const result = await previewErrorSetup({
        mcpConfig: config,
        employerId: Number(args.employerId),
        employmentNumber: asNullableString(args.employmentNumber),
        hit,
      });
      return jsonToolResult({ ok: true, ...result });
    } catch (error) {
      return operationErrorToolResult(config, 'db_preview_error_setup', error);
    }
  };
}
