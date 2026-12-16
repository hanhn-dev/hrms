import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CommentExpandOptions,
  CommentFormat,
} from 'azure-devops-node-api/interfaces/WorkItemTrackingInterfaces.js';
import type { AzureDevOpsClient } from '../client.js';
import type { AzureDevOpsConfig } from '../types.js';
import {
  addWorkItemComment,
  deleteWorkItemComment,
  getWorkItemComments,
  updateWorkItemComment,
} from '../work-item-comments.js';

const mockConfig: AzureDevOpsConfig = {
  orgUrl: 'https://dev.azure.com/myorg',
  project: 'MyProject',
  token: 'token',
};

const mockWitApi = {
  getComments: vi.fn(),
};

const mockClient = {
  config: mockConfig,
  getWorkItemTrackingApi: vi.fn().mockResolvedValue(mockWitApi),
  postJson: vi.fn(),
  patchJson: vi.fn(),
  deleteJson: vi.fn(),
} as unknown as AzureDevOpsClient;

describe('getWorkItemComments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps markdown comments and omits deleted ones', async () => {
    mockWitApi.getComments.mockResolvedValue({
      totalCount: 3,
      continuationToken: 'next',
      comments: [
        {
          id: 2,
          text: 'Latest note',
          format: CommentFormat.Markdown,
          createdBy: { displayName: 'QA' },
          createdDate: '2026-08-20T10:00:00Z',
          isDeleted: false,
        },
        {
          id: 1,
          text: '<p>Old note</p>',
          format: CommentFormat.Html,
          createdBy: { displayName: 'Dev' },
          createdDate: '2026-08-19T10:00:00Z',
          isDeleted: false,
        },
        {
          id: 99,
          text: 'gone',
          isDeleted: true,
        },
      ],
    });

    const result = await getWorkItemComments(mockClient, 1234, 50);

    expect(mockWitApi.getComments).toHaveBeenCalledWith(
      'MyProject',
      1234,
      50,
      undefined,
      false,
      CommentExpandOptions.RenderedText,
      expect.anything(),
    );
    expect(result.workItemId).toBe(1234);
    expect(result.totalCount).toBe(3);
    expect(result.hasMore).toBe(true);
    expect(result.comments).toEqual([
      {
        id: 2,
        author: 'QA',
        createdDate: '2026-08-20T10:00:00Z',
        text: 'Latest note',
      },
      {
        id: 1,
        author: 'Dev',
        createdDate: '2026-08-19T10:00:00Z',
        text: 'Old note',
      },
    ]);
  });

  it('uses rendered HTML when markdown text is omitted', async () => {
    mockWitApi.getComments.mockResolvedValue({
      totalCount: 1,
      comments: [
        {
          id: 7,
          text: '',
          renderedText: '<p>Verified on staging</p>',
          format: CommentFormat.Markdown,
          createdBy: { displayName: 'QA' },
          createdDate: '2026-10-28T12:48:09Z',
          isDeleted: false,
        },
      ],
    });

    const result = await getWorkItemComments(mockClient, 179243);
    expect(result.comments).toEqual([
      {
        id: 7,
        author: 'QA',
        createdDate: '2026-10-28T12:48:09Z',
        text: 'Verified on staging',
      },
    ]);
  });

  it('sets hasMore false when there is no continuation token', async () => {
    mockWitApi.getComments.mockResolvedValue({
      totalCount: 0,
      comments: [],
    });

    const result = await getWorkItemComments(mockClient, 1234);
    expect(result.hasMore).toBe(false);
    expect(result.comments).toEqual([]);
  });
});

describe('addWorkItemComment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('posts markdown via the format-aware comments API', async () => {
    vi.mocked(mockClient.postJson).mockResolvedValue({
      id: 55,
      text: 'Fixed in PR #42 @ deadbeef',
      format: 'markdown',
    });

    const result = await addWorkItemComment(mockClient, 1234, 'Fixed in PR #42 @ deadbeef');

    expect(mockClient.postJson).toHaveBeenCalledWith(
      'https://dev.azure.com/myorg/MyProject/_apis/wit/workItems/1234/comments?format=markdown&api-version=7.1-preview.4',
      { text: 'Fixed in PR #42 @ deadbeef' },
    );
    expect(result).toEqual({
      workItemId: 1234,
      commentId: 55,
      text: 'Fixed in PR #42 @ deadbeef',
    });
  });

  it('rejects empty text', async () => {
    await expect(addWorkItemComment(mockClient, 1234, '  ')).rejects.toThrow('Comment text is required');
  });
});

describe('updateWorkItemComment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('patches markdown via the format-aware comments API', async () => {
    vi.mocked(mockClient.patchJson).mockResolvedValue({
      id: 55,
      text: '## Team briefing\n\nUpdated',
      format: 'markdown',
    });

    const result = await updateWorkItemComment(
      mockClient,
      1234,
      55,
      '## Team briefing\n\nUpdated',
    );

    expect(mockClient.patchJson).toHaveBeenCalledWith(
      'https://dev.azure.com/myorg/MyProject/_apis/wit/workItems/1234/comments/55?format=markdown&api-version=7.1-preview.4',
      { text: '## Team briefing\n\nUpdated' },
    );
    expect(result).toEqual({
      workItemId: 1234,
      commentId: 55,
      text: '## Team briefing\n\nUpdated',
    });
  });

  it('rejects invalid comment id', async () => {
    await expect(updateWorkItemComment(mockClient, 1234, 0, 'x')).rejects.toThrow(
      'Comment id must be a positive integer',
    );
  });
});

describe('deleteWorkItemComment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deletes via the comments API and returns a receipt', async () => {
    vi.mocked(mockClient.deleteJson).mockResolvedValue(undefined);

    const result = await deleteWorkItemComment(mockClient, 1234, 55);

    expect(mockClient.deleteJson).toHaveBeenCalledWith(
      'https://dev.azure.com/myorg/MyProject/_apis/wit/workItems/1234/comments/55?api-version=7.1-preview.4',
    );
    expect(result).toEqual({ workItemId: 1234, commentId: 55, deleted: true });
  });
});
