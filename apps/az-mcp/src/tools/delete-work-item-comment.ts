import { deleteWorkItemComment, type AzureDevOpsClient } from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export type DeleteWorkItemCommentToolArgs = {
  id: number;
  commentId: number;
};

export function createDeleteWorkItemCommentHandler(client: AzureDevOpsClient) {
  return async (args: DeleteWorkItemCommentToolArgs): Promise<ToolResult> => {
    try {
      const receipt = await deleteWorkItemComment(client, args.id, args.commentId);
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
