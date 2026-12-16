import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  updateWorkItemComment: vi.fn(),
  AzureDevOpsClient: vi.fn(),
}));

import { updateWorkItemComment } from '@hrms/azure-devops';
import type { AzureDevOpsClient, UpdateWorkItemCommentResult } from '@hrms/azure-devops';
import { createUpdateWorkItemCommentHandler } from '../../tools/update-work-item-comment.js';

const mockClient = {} as AzureDevOpsClient;

const mockReceipt: UpdateWorkItemCommentResult = {
  workItemId: 1234,
  commentId: 55,
  text: '## Team briefing\n\nUpdated',
};

describe('az_update_work_item_comment tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns a comment receipt', async () => {
    vi.mocked(updateWorkItemComment).mockResolvedValue(mockReceipt);
    const handler = createUpdateWorkItemCommentHandler(mockClient);
    const result = await handler({
      id: 1234,
      commentId: 55,
      text: '## Team briefing\n\nUpdated',
    });

    expect(result.isError).toBeFalsy();
    expect(updateWorkItemComment).toHaveBeenCalledWith(
      mockClient,
      1234,
      55,
      '## Team briefing\n\nUpdated',
    );
    const parsed = JSON.parse(result.content[0]!.text) as UpdateWorkItemCommentResult;
    expect(parsed.commentId).toBe(55);
  });
});
