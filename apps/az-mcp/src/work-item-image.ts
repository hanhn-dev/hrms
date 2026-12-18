import { AzureDevOpsClient } from '@hrms/azure-devops';
import {
  MAX_WORK_ITEM_ATTACHMENT_BYTES,
  readWorkItemAttachment,
  type WorkItemAttachmentContent,
} from './work-item-attachment.js';

export const MAX_WORK_ITEM_IMAGE_BYTES = MAX_WORK_ITEM_ATTACHMENT_BYTES;

export type WorkItemImage = Omit<WorkItemAttachmentContent, 'isImage'>;

export async function readWorkItemImage(
  client: AzureDevOpsClient,
  workItemId: number,
  attachmentId: string,
): Promise<WorkItemImage> {
  const attachment = await readWorkItemAttachment(client, workItemId, attachmentId, {
    requireImage: true,
  });

  return {
    workItemId: attachment.workItemId,
    attachmentId: attachment.attachmentId,
    name: attachment.name,
    mimeType: attachment.mimeType,
    size: attachment.size,
    data: attachment.data,
  };
}
