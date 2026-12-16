import {
  createPullRequestThread,
  type AzureDevOpsClient,
  type CreatePullRequestThreadRequest,
} from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export function createCreatePullRequestThreadHandler(client: AzureDevOpsClient) {
  return async (args: CreatePullRequestThreadRequest): Promise<ToolResult> => {
    try {
      const receipt = await createPullRequestThread(client, args);
      return {
        content: [{ type: 'text', text: JSON.stringify(receipt) }],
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
