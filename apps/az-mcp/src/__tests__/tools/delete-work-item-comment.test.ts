import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  deleteWorkItemComment: vi.fn(),
  AzureDevOpsClient: vi.fn(),
}));

import { deleteWorkItemComment } from '@hrms/azure-devops';
import type { AzureDevOpsClient, DeleteWorkItemCommentResult } from '@hrms/azure-devops';
import { createDeleteWorkItemCommentHandler } from '../../tools/delete-work-item-comment.js';

const mockClient = {} as AzureDevOpsClient;

const mockReceipt: DeleteWorkItemCommentResult = {
  workItemId: 1234,
  commentId: 55,
  deleted: true,
};

describe('az_delete_work_item_comment tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns a delete receipt', async () => {
    vi.mocked(deleteWorkItemComment).mockResolvedValue(mockReceipt);
    const handler = createDeleteWorkItemCommentHandler(mockClient);
    const result = await handler({ id: 1234, commentId: 55 });

    expect(result.isError).toBeFalsy();
    expect(deleteWorkItemComment).toHaveBeenCalledWith(mockClient, 1234, 55);
    const parsed = JSON.parse(result.content[0]!.text) as DeleteWorkItemCommentResult;
    expect(parsed.deleted).toBe(true);
  });
});
