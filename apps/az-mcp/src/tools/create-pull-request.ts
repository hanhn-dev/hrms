import {
  createPullRequest,
  type AzureDevOpsClient,
  type CreatePullRequestInput,
} from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export function createCreatePullRequestHandler(client: AzureDevOpsClient) {
  return async (args: CreatePullRequestInput): Promise<ToolResult> => {
    try {
      const receipt = await createPullRequest(client, args);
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
