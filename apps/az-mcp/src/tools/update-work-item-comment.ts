import { updateWorkItemComment, type AzureDevOpsClient } from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export type UpdateWorkItemCommentToolArgs = {
  id: number;
  commentId: number;
  text: string;
};

export function createUpdateWorkItemCommentHandler(client: AzureDevOpsClient) {
  return async (args: UpdateWorkItemCommentToolArgs): Promise<ToolResult> => {
    try {
      const receipt = await updateWorkItemComment(client, args.id, args.commentId, args.text);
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
