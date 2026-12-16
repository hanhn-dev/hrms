import {
  replyToPullRequestThread,
  type AzureDevOpsClient,
  type ReplyToPullRequestThreadRequest,
} from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export function createReplyPullRequestThreadHandler(client: AzureDevOpsClient) {
  return async (args: ReplyToPullRequestThreadRequest): Promise<ToolResult> => {
    try {
      const receipt = await replyToPullRequestThread(client, args);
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
