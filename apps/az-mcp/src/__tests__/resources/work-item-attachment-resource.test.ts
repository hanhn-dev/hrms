import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  getWorkItem: vi.fn(),
  AzureDevOpsClient: vi.fn(),
}));

import { getWorkItem } from '@hrms/azure-devops';
import type { AzureDevOpsClient, WorkItem } from '@hrms/azure-devops';
import { createWorkItemAttachmentResourceHandler } from '../../resources/work-item-attachment-resource.js';

const mockClient = {
  getAttachmentContent: vi.fn(),
} as unknown as AzureDevOpsClient;

const mockWorkItem: WorkItem = {
  id: 1234,
  title: 'Test Story',
  type: 'User Story',
  state: 'Active',
  description: 'Description text',
  acceptanceCriteria: '-   AC 1\n-   AC 2',
  attachments: [
    {
      id: 'doc-1',
      name: 'notes.pdf',
      url: 'https://dev.azure.com/myorg/_apis/wit/attachments/doc-1?fileName=notes.pdf',
      comment: null,
      contentType: 'application/pdf',
      size: 4096,
      isImage: false,
      resourceUri: 'azdo://workitem/1234/attachments/doc-1',
    },
    {
      id: 'img-1',
      name: 'mockup.png',
      url: 'https://dev.azure.com/myorg/_apis/wit/attachments/img-1?fileName=mockup.png',
      comment: null,
      contentType: 'image/png',
      size: 2048,
      isImage: true,
      resourceUri: 'azdo://workitem/1234/images/img-1',
    },
  ],
  tags: ['auth', 'ux'],
  assignedTo: 'Jane Smith',
  iterationPath: 'MyProject\\Sprint 1',
  areaPath: 'MyProject',
  parentId: 1100,
  reproSteps: '',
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
    acceptanceCriteriaEmpty: false,
    acceptanceCriteriaLooksBuriedInDescription: false,
    descriptionThin: false,
    childCount: 0,
    relatedCount: 0,
    imageCount: 1,
    nonImageAttachmentCount: 1,
    acItemCount: 0,
  },
  hints: [],
  url: 'https://dev.azure.com/myorg/_workitems/edit/1234',
};

describe('work-item attachment resource handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getWorkItem).mockResolvedValue(mockWorkItem);
    vi.mocked(mockClient.getAttachmentContent).mockResolvedValue(Buffer.from('%PDF-binary'));
  });

  it('returns blob resource contents for a valid non-image attachment URI', async () => {
    const handler = createWorkItemAttachmentResourceHandler(mockClient);
    const uri = new URL('azdo://workitem/1234/attachments/doc-1');

    const result = await handler(uri, { id: '1234', attachmentId: 'doc-1' });

    expect(result.contents).toHaveLength(1);
    expect(result.contents[0]).toEqual({
      uri: 'azdo://workitem/1234/attachments/doc-1',
      mimeType: 'application/pdf',
      blob: Buffer.from('%PDF-binary').toString('base64'),
    });
    expect(getWorkItem).toHaveBeenCalledWith(mockClient, 1234);
    expect(mockClient.getAttachmentContent).toHaveBeenCalledWith(
      'https://dev.azure.com/myorg/_apis/wit/attachments/doc-1?fileName=notes.pdf',
    );
  });

  it('returns blob resource contents for an image attachment URI', async () => {
    vi.mocked(mockClient.getAttachmentContent).mockResolvedValue(Buffer.from('png-binary'));
    const handler = createWorkItemAttachmentResourceHandler(mockClient);
    const uri = new URL('azdo://workitem/1234/attachments/img-1');

    const result = await handler(uri, { id: '1234', attachmentId: 'img-1' });

    expect(result.contents[0]).toEqual({
      uri: 'azdo://workitem/1234/attachments/img-1',
      mimeType: 'image/png',
      blob: Buffer.from('png-binary').toString('base64'),
    });
  });

  it('throws when the attachment does not belong to the work item', async () => {
    const handler = createWorkItemAttachmentResourceHandler(mockClient);
    const uri = new URL('azdo://workitem/1234/attachments/missing');

    await expect(handler(uri, { id: '1234', attachmentId: 'missing' })).rejects.toThrow(
      'Attachment missing not found on work item 1234',
    );
  });
});
