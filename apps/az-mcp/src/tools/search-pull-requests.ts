import {
  emptyPullRequestSearchCriteria,
  searchPullRequests,
  type AzureDevOpsClient,
  type PullRequestDateField,
  type PullRequestSearchCriteria,
} from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export type SearchPullRequestsToolArgs = {
  workItemIds?: string;
  authorIds?: string[];
  statuses?: string[];
  dateField?: PullRequestDateField;
  dateFrom?: string;
  dateTo?: string;
  titleContains?: string;
  skip?: number;
};

export function createSearchPullRequestsHandler(client: AzureDevOpsClient) {
  return async (args: SearchPullRequestsToolArgs): Promise<ToolResult> => {
    try {
      const base = emptyPullRequestSearchCriteria();
      const criteria: PullRequestSearchCriteria = {
        ...base,
        workItemIds: args.workItemIds?.trim() ?? '',
        titleContains: args.titleContains?.trim() ?? '',
        authorIds: args.authorIds ?? [],
        statuses: args.statuses ?? [],
        dateField: args.dateField ?? 'opened',
        dateFrom: args.dateFrom?.trim() || null,
        dateTo: args.dateTo?.trim() || null,
      };
      const result = await searchPullRequests(client, criteria, args.skip ?? 0);
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: 'text', text: message }],
        isError: true,
      };
    }
  };
}
