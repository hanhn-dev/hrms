import {
  searchStoredProcedureText,
  type DatabaseMcpConfig,
} from '@hrms/database-inspector';
import { traceError } from '@hrms/error-trace/server';

import { jsonToolResult, operationErrorToolResult, type ToolCallback } from '../tool-types.js';

export function createTraceErrorHandler(config: DatabaseMcpConfig): ToolCallback {
  return async (args) => {
    const query = String(args.query ?? '');
    const exactMatch = args.exactMatch === true;
    const includeLocalScan = args.includeLocalScan !== false;
    const includeLiveDb = args.includeLiveDb !== false;
    const enrichPlan = args.enrichPlan !== false;
    const limit = typeof args.limit === 'number' ? args.limit : undefined;
    const enrichLimit = typeof args.enrichLimit === 'number' ? args.enrichLimit : undefined;
    const employerId = typeof args.employerId === 'number' ? args.employerId : null;
    const employmentNumber =
      typeof args.employmentNumber === 'string' ? args.employmentNumber : null;
    const catalogPath =
      typeof args.catalogPath === 'string' ? args.catalogPath : undefined;

    try {
      let liveMatches: Array<{ schema: string; name: string; definition: string }> | undefined;

      // Probe catalog/local first without live; fetch live only when needed or forced.
      const firstPass = traceError({
        query,
        exactMatch,
        limit,
        includeLocalScan,
        includeLiveDb: false,
        enrichPlan: false,
        employerId,
        employmentNumber,
        catalogPath,
      });

      const needLive =
        includeLiveDb &&
        (firstPass.hits.length === 0 || args.forceLiveDb === true);

      if (needLive && config.engine === 'sqlserver') {
        const live = await searchStoredProcedureText(config, {
          query,
          limit: limit ?? 25,
        });
        liveMatches = live.matches.map((match) => ({
          schema: match.schema,
          name: match.name,
          definition: match.definition,
        }));
        if (live.warnings.length > 0) {
          firstPass.liveNotes.push(...live.warnings);
        }
      }

      const result = traceError({
        query,
        exactMatch,
        limit,
        includeLocalScan,
        includeLiveDb: needLive,
        enrichPlan,
        enrichLimit,
        employerId,
        employmentNumber,
        catalogPath,
        liveMatches,
      });

      if (firstPass.liveNotes.length > 0 && result.liveNotes.length === 0) {
        result.liveNotes.push(...firstPass.liveNotes);
      } else if (firstPass.liveNotes.length > 0) {
        for (const note of firstPass.liveNotes) {
          if (!result.liveNotes.includes(note)) {
            result.liveNotes.push(note);
          }
        }
      }

      return jsonToolResult(result);
    } catch (error) {
      return operationErrorToolResult(config, 'db_trace_error', error);
    }
  };
}
