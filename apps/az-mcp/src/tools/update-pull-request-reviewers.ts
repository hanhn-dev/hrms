import {
  updatePullRequestReviewers,
  type AzureDevOpsClient,
  type UpdatePullRequestReviewersInput,
} from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export function createUpdatePullRequestReviewersHandler(client: AzureDevOpsClient) {
  return async (args: UpdatePullRequestReviewersInput): Promise<ToolResult> => {
    try {
      const receipt = await updatePullRequestReviewers(client, args);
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
