import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  addWorkItemComment: vi.fn(),
  AzureDevOpsClient: vi.fn(),
}));

import { addWorkItemComment } from '@hrms/azure-devops';
import type { AddWorkItemCommentResult, AzureDevOpsClient } from '@hrms/azure-devops';
import { createAddWorkItemCommentHandler } from '../../tools/add-work-item-comment.js';

const mockClient = {} as AzureDevOpsClient;

const mockReceipt: AddWorkItemCommentResult = {
  workItemId: 1234,
  commentId: 55,
  text: 'Fixed in PR #42 @ deadbeef',
};

describe('az_add_work_item_comment tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns a comment receipt', async () => {
    vi.mocked(addWorkItemComment).mockResolvedValue(mockReceipt);
    const handler = createAddWorkItemCommentHandler(mockClient);
    const result = await handler({ id: 1234, text: 'Fixed in PR #42 @ deadbeef' });

    expect(result.isError).toBeFalsy();
    expect(addWorkItemComment).toHaveBeenCalledWith(mockClient, 1234, 'Fixed in PR #42 @ deadbeef');
    const parsed = JSON.parse(result.content[0]!.text) as AddWorkItemCommentResult;
    expect(parsed.commentId).toBe(55);
  });
});
