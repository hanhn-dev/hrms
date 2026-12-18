import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  getWorkItem: vi.fn(),
  AzureDevOpsClient: vi.fn(),
}));

import { getWorkItem } from '@hrms/azure-devops';
import type { AzureDevOpsClient, WorkItem } from '@hrms/azure-devops';
import { createGetWorkItemAttachmentHandler } from '../../tools/get-work-item-attachment.js';
import { MAX_WORK_ITEM_ATTACHMENT_BYTES } from '../../work-item-attachment.js';

const mockClient = {
  getAttachmentContent: vi.fn(),
} as unknown as AzureDevOpsClient;

const mockWorkItem: WorkItem = {
  id: 1234,
  title: 'Bug',
  type: 'Bug',
  state: 'Active',
  description: 'desc',
  reproSteps: 'steps',
  acceptanceCriteria: '',
  attachments: [
    {
      id: 'doc-1',
      name: 'notes.pdf',
      url: 'https://dev.azure.com/myorg/_apis/wit/attachments/doc-1?fileName=notes.pdf',
      comment: null,
      contentType: 'application/pdf',
      size: 100,
      isImage: false,
      resourceUri: 'azdo://workitem/1234/attachments/doc-1',
    },
    {
      id: 'img-1',
      name: 'shot.png',
      url: 'https://dev.azure.com/myorg/_apis/wit/attachments/img-1?fileName=shot.png',
      comment: null,
      contentType: 'image/png',
      size: 12,
      isImage: true,
      resourceUri: 'azdo://workitem/1234/images/img-1',
    },
    {
      id: 'huge',
      name: 'huge.pdf',
      url: 'https://dev.azure.com/myorg/_apis/wit/attachments/huge',
      comment: null,
      contentType: 'application/pdf',
      size: MAX_WORK_ITEM_ATTACHMENT_BYTES + 1,
      isImage: false,
      resourceUri: 'azdo://workitem/1234/attachments/huge',
    },
  ],
  tags: [],
  assignedTo: null,
  iterationPath: '',
  areaPath: '',
  parentId: null,
  priority: null,
  severity: null,
  createdDate: null,
  changedDate: null,
  createdBy: null,
  childIds: [],
  relatedWorkItemIds: [],
  acceptanceCriteriaItems: [],
  inlineImages: [],
  links: [],
  coverage: {
    acceptanceCriteriaEmpty: true,
    acceptanceCriteriaLooksBuriedInDescription: false,
    descriptionThin: true,
    childCount: 0,
    relatedCount: 0,
    imageCount: 1,
    nonImageAttachmentCount: 2,
    acItemCount: 0,
  },
  hints: [],
  url: 'https://dev.azure.com/myorg/_workitems/edit/1234',
};

describe('az_get_work_item_attachment tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getWorkItem).mockResolvedValue(mockWorkItem);
    vi.mocked(mockClient.getAttachmentContent).mockResolvedValue(Buffer.from('%PDF-binary'));
  });

  it('returns embedded resource content for a valid non-image attachment', async () => {
    const handler = createGetWorkItemAttachmentHandler(mockClient);
    const result = await handler({ id: 1234, attachmentId: 'doc-1' });

    expect(result.isError).toBeFalsy();
    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({
        workItemId: 1234,
        attachmentId: 'doc-1',
        name: 'notes.pdf',
        mimeType: 'application/pdf',
        size: 100,
        isImage: false,
      }),
    });
    expect(result.content[1]).toEqual({
      type: 'resource',
      resource: {
        uri: 'azdo://workitem/1234/attachments/doc-1',
        mimeType: 'application/pdf',
        blob: Buffer.from('%PDF-binary').toString('base64'),
      },
    });
  });

  it('returns embedded resource content for an image attachment', async () => {
    vi.mocked(mockClient.getAttachmentContent).mockResolvedValue(Buffer.from('png-binary'));
    const handler = createGetWorkItemAttachmentHandler(mockClient);
    const result = await handler({ id: 1234, attachmentId: 'img-1' });

    expect(result.isError).toBeFalsy();
    expect(result.content[0]).toMatchObject({ type: 'text' });
    expect(JSON.parse((result.content[0] as { text: string }).text)).toMatchObject({
      attachmentId: 'img-1',
      isImage: true,
      mimeType: 'image/png',
    });
    expect(result.content[1]).toEqual({
      type: 'resource',
      resource: {
        uri: 'azdo://workitem/1234/attachments/img-1',
        mimeType: 'image/png',
        blob: Buffer.from('png-binary').toString('base64'),
      },
    });
  });

  it('returns isError when the attachment is missing', async () => {
    const handler = createGetWorkItemAttachmentHandler(mockClient);
    const result = await handler({ id: 1234, attachmentId: 'missing' });

    expect(result.isError).toBe(true);
    expect(result.content[0]).toMatchObject({ type: 'text', text: expect.stringContaining('not found') });
  });

  it('returns isError when the attachment exceeds the size cap', async () => {
    const handler = createGetWorkItemAttachmentHandler(mockClient);
    const result = await handler({ id: 1234, attachmentId: 'huge' });

    expect(result.isError).toBe(true);
    expect(result.content[0]).toMatchObject({ type: 'text', text: expect.stringContaining('exceeds') });
  });
});
