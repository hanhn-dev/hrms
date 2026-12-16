import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  replyToPullRequestThread: vi.fn(),
  AzureDevOpsClient: vi.fn(),
}));

import { replyToPullRequestThread } from '@hrms/azure-devops';
import type { AzureDevOpsClient, ReplyToPullRequestThreadResponse } from '@hrms/azure-devops';
import { createReplyPullRequestThreadHandler } from '../../tools/reply-pull-request-thread.js';

const mockClient = {} as AzureDevOpsClient;

const mockReceipt: ReplyToPullRequestThreadResponse = {
  pullRequestId: 501,
  threadId: 11,
  status: 'active',
  reply: { id: 77, content: 'Fixed: null check' },
  headCommitId: 'abc123',
};

describe('az_reply_pull_request_thread tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns a reply receipt', async () => {
    vi.mocked(replyToPullRequestThread).mockResolvedValue(mockReceipt);
    const handler = createReplyPullRequestThreadHandler(mockClient);
    const result = await handler({
      pullRequest: 501,
      threadId: 11,
      content: 'Fixed: null check',
    });

    expect(result.isError).toBeFalsy();
    expect(replyToPullRequestThread).toHaveBeenCalledWith(mockClient, {
      pullRequest: 501,
      threadId: 11,
      content: 'Fixed: null check',
    });
    const parsed = JSON.parse(result.content[0]!.text) as ReplyToPullRequestThreadResponse;
    expect(parsed.headCommitId).toBe('abc123');
    expect(parsed.reply.id).toBe(77);
  });
});
