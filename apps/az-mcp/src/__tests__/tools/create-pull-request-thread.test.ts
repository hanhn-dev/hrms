import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  createPullRequestThread: vi.fn(),
  AzureDevOpsClient: vi.fn(),
}));

import { createPullRequestThread } from '@hrms/azure-devops';
import type { AzureDevOpsClient, CreatePullRequestThreadResponse } from '@hrms/azure-devops';
import { createCreatePullRequestThreadHandler } from '../../tools/create-pull-request-thread.js';

const mockClient = {} as AzureDevOpsClient;

const mockReceipt: CreatePullRequestThreadResponse = {
  pullRequestId: 501,
  threadId: 42,
  status: 'active',
  comment: { id: 99, content: 'Please null-check' },
  filePath: '/src/login.ts',
  line: 12,
  headCommitId: 'abc123',
};

describe('az_create_pull_request_thread tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns a create-thread receipt', async () => {
    vi.mocked(createPullRequestThread).mockResolvedValue(mockReceipt);
    const handler = createCreatePullRequestThreadHandler(mockClient);
    const result = await handler({
      pullRequest: 501,
      content: 'Please null-check',
      filePath: '/src/login.ts',
      line: 12,
    });

    expect(result.isError).toBeFalsy();
    expect(createPullRequestThread).toHaveBeenCalledWith(mockClient, {
      pullRequest: 501,
      content: 'Please null-check',
      filePath: '/src/login.ts',
      line: 12,
    });
    const parsed = JSON.parse(result.content[0]!.text) as CreatePullRequestThreadResponse;
    expect(parsed.threadId).toBe(42);
    expect(parsed.comment.id).toBe(99);
  });

  it('returns isError when create fails', async () => {
    vi.mocked(createPullRequestThread).mockRejectedValue(new Error('Comment content is required'));
    const handler = createCreatePullRequestThreadHandler(mockClient);
    const result = await handler({ pullRequest: 501, content: '  ' });

    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toBe('Comment content is required');
  });
});
