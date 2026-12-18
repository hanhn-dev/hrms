import { AzureDevOpsClient } from '@hrms/azure-devops';
import { readWorkItemAttachment } from '../work-item-attachment.js';

type AttachmentToolResult = {
  content: Array<
    | { type: 'text'; text: string }
    | {
        type: 'resource';
        resource: { uri: string; mimeType: string; blob: string };
      }
  >;
  isError?: boolean;
};

export function createGetWorkItemAttachmentHandler(client: AzureDevOpsClient) {
  return async ({
    id,
    attachmentId,
  }: {
    id: number;
    attachmentId: string;
  }): Promise<AttachmentToolResult> => {
    try {
      const attachment = await readWorkItemAttachment(client, id, attachmentId);
      const uri = `azdo://workitem/${attachment.workItemId}/attachments/${attachment.attachmentId}`;
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              workItemId: attachment.workItemId,
              attachmentId: attachment.attachmentId,
              name: attachment.name,
              mimeType: attachment.mimeType,
              size: attachment.size,
              isImage: attachment.isImage,
            }),
          },
          {
            type: 'resource',
            resource: {
              uri,
              mimeType: attachment.mimeType,
              blob: attachment.data.toString('base64'),
            },
          },
        ],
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
