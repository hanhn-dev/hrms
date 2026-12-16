import type { IdentityRefWithVote } from 'azure-devops-node-api/interfaces/GitInterfaces.js';
import { searchIdentities } from './catalog.js';
import { classifyPullRequestLookupError, getAzureDevOpsErrorMessage, type AzureDevOpsClient } from './client.js';
import { parsePullRequestReference, resolvePullRequest } from './pull-request-detail.js';
import type {
  PullRequestReviewer,
  PullRequestReviewerUpdate,
  UpdatePullRequestReviewersInput,
  UpdatePullRequestReviewersResult,
} from './types.js';

function normalizeReviewerVote(vote: number | undefined): PullRequestReviewer['vote'] {
  switch (vote) {
    case 10:
      return 'approved';
    case 5:
      return 'approved_with_suggestions';
    case 0:
      return 'no_vote';
    case -5:
      return 'waiting_for_author';
    case -10:
      return 'rejected';
    default:
      return 'unknown';
  }
}

function mapReviewer(reviewer: IdentityRefWithVote): PullRequestReviewer {
  const displayName =
    typeof reviewer.displayName === 'string' && reviewer.displayName.trim().length > 0
      ? reviewer.displayName.trim()
      : typeof reviewer.uniqueName === 'string' && reviewer.uniqueName.trim().length > 0
        ? reviewer.uniqueName.trim()
        : null;

  return {
    displayName,
    vote: normalizeReviewerVote(reviewer.vote),
    isRequired: reviewer.isRequired === true,
  };
}

function reviewerQuery(update: PullRequestReviewerUpdate): string {
  if (typeof update.id === 'string' && update.id.trim().length > 0) {
    return update.id.trim();
  }
  if (typeof update.email === 'string' && update.email.trim().length > 0) {
    return update.email.trim();
  }
  if (typeof update.displayName === 'string' && update.displayName.trim().length > 0) {
    return update.displayName.trim();
  }
  throw new Error('Each reviewer needs id, displayName, or email');
}

async function resolveReviewerId(
  client: AzureDevOpsClient,
  update: PullRequestReviewerUpdate,
): Promise<string> {
  if (typeof update.id === 'string' && update.id.trim().length > 0) {
    return update.id.trim();
  }

  const query = reviewerQuery(update);
  const matches = await searchIdentities(client, query);
  if (matches.length === 0) {
    throw new Error(`No Azure DevOps identity matched reviewer "${query}"`);
  }

  const exact = matches.filter(
    (member) => member.displayName.localeCompare(query, undefined, { sensitivity: 'accent' }) === 0,
  );
  if (exact.length === 1) {
    return exact[0]!.id;
  }
  if (matches.length === 1) {
    return matches[0]!.id;
  }

  const names = matches.map((member) => `${member.displayName} (${member.id})`).join(', ');
  throw new Error(
    `Ambiguous reviewer "${query}"; candidates: ${names}. Pass id to disambiguate.`,
  );
}

/**
 * Adds or updates pull request reviewers, including required vs optional.
 */
export async function updatePullRequestReviewers(
  client: AzureDevOpsClient,
  input: UpdatePullRequestReviewersInput,
): Promise<UpdatePullRequestReviewersResult> {
  if (!Array.isArray(input.reviewers) || input.reviewers.length === 0) {
    throw new Error('At least one reviewer is required');
  }

  const reference = parsePullRequestReference(input.pullRequest);
  const { pullRequest, projectId, repositoryId } = await resolvePullRequest(client, reference);
  const pullRequestId = pullRequest.pullRequestId ?? reference.pullRequestId;
  const gitApi = await client.getGitApi();

  try {
    for (const update of input.reviewers) {
      const reviewerId = await resolveReviewerId(client, update);
      const payload: IdentityRefWithVote = {
        id: reviewerId,
        isRequired: update.isRequired === true,
      };
      await gitApi.createPullRequestReviewer(
        payload,
        repositoryId,
        pullRequestId,
        reviewerId,
        projectId,
      );
    }

    const reviewers = await gitApi.getPullRequestReviewers(repositoryId, pullRequestId, projectId);
    return {
      pullRequestId,
      reviewers: (reviewers ?? []).map(mapReviewer),
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('No Azure DevOps identity') ||
        error.message.startsWith('Ambiguous reviewer') ||
        error.message.startsWith('Each reviewer needs'))
    ) {
      throw error;
    }
    const status = classifyPullRequestLookupError(error);
    if (status === 'inaccessible') {
      throw new Error(`Pull request ${pullRequestId} is inaccessible`);
    }
    throw new Error(`Azure DevOps pull request reviewer error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}
