import {
  PULL_REQUEST_THREAD_STATUS_OPTIONS,
  updatePullRequestThreadStatus,
  type AzureDevOpsClient,
  type UpdatePullRequestThreadStatusRequest,
} from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export { PULL_REQUEST_THREAD_STATUS_OPTIONS };

export function createUpdatePullRequestThreadHandler(client: AzureDevOpsClient) {
  return async (args: UpdatePullRequestThreadStatusRequest): Promise<ToolResult> => {
    try {
      const receipt = await updatePullRequestThreadStatus(client, args);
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
