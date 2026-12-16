import { addWorkItemComment, type AzureDevOpsClient } from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export type AddWorkItemCommentToolArgs = {
  id: number;
  text: string;
};

export function createAddWorkItemCommentHandler(client: AzureDevOpsClient) {
  return async (args: AddWorkItemCommentToolArgs): Promise<ToolResult> => {
    try {
      // Posts as Markdown (`?format=markdown`) so headings/lists render in ADO.
      const receipt = await addWorkItemComment(client, args.id, args.text);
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
