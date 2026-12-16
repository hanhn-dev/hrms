import {
  listTeamIterations,
  type AzureDevOpsClient,
  type TeamIterationTimeframe,
} from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export type ListIterationsToolArgs = {
  timeframe?: TeamIterationTimeframe;
  team?: string;
};

export function createListIterationsHandler(client: AzureDevOpsClient) {
  return async (args: ListIterationsToolArgs): Promise<ToolResult> => {
    try {
      if (args.timeframe !== undefined) {
        const iterations = await listTeamIterations(client, args.timeframe, args.team);
        return {
          content: [{ type: 'text', text: JSON.stringify({ iterations }) }],
        };
      }

      // Default: current sprint plus recent past (up to 5) for create/search defaults.
      const [current, past] = await Promise.all([
        listTeamIterations(client, 'current', args.team),
        listTeamIterations(client, 'past', args.team),
      ]);
      const iterations = [...current, ...past.slice(0, 5)];
      return {
        content: [{ type: 'text', text: JSON.stringify({ iterations }) }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: 'text', text: message }],
        isError: true,
      };
    }
  };
}
