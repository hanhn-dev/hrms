import {
  listPullRequests,
  type AzureDevOpsClient,
  type ListPullRequestsFilter,
} from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export type ListPullRequestsToolArgs = ListPullRequestsFilter;

export function createListPullRequestsHandler(client: AzureDevOpsClient) {
  return async (args: ListPullRequestsToolArgs): Promise<ToolResult> => {
    try {
      const result = await listPullRequests(client, args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }],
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
