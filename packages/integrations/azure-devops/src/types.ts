export interface WorkItemAttachment {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly comment: string | null;
  readonly contentType: string | null;
  readonly size: number | null;
  readonly isImage: boolean;
  readonly resourceUri: string | null;
}

export interface WorkItemInlineImage {
  readonly alt: string;
  readonly src: string;
}

export interface AcceptanceCriteriaItem {
  readonly id: string;
  readonly text: string;
  readonly source: 'field' | 'description';
  readonly observable: boolean;
}

export interface WorkItemCoverage {
  readonly acceptanceCriteriaEmpty: boolean;
  readonly acceptanceCriteriaLooksBuriedInDescription: boolean;
  readonly descriptionThin: boolean;
  readonly childCount: number;
  readonly relatedCount: number;
  readonly imageCount: number;
  readonly nonImageAttachmentCount: number;
  readonly acItemCount: number;
}

export interface WorkItem {
  readonly id: number;
  readonly title: string;
  readonly type: string;
  readonly state: string;
  readonly description: string;
  readonly reproSteps: string;
  readonly acceptanceCriteria: string;
  readonly acceptanceCriteriaItems: readonly AcceptanceCriteriaItem[];
  readonly inlineImages: readonly WorkItemInlineImage[];
  readonly attachments: readonly WorkItemAttachment[];
  readonly tags: readonly string[];
  readonly assignedTo: string | null;
  readonly iterationPath: string;
  readonly areaPath: string;
  readonly parentId: number | null;
  /** Scrum Effort (`Microsoft.VSTS.Scheduling.Effort`); null when unset. */
  readonly effort: number | null;
  readonly priority: number | null;
  readonly severity: string | null;
  readonly createdDate: string | null;
  readonly changedDate: string | null;
  readonly createdBy: string | null;
  readonly childIds: readonly number[];
  readonly relatedWorkItemIds: readonly number[];
  readonly links: readonly WorkItemLink[];
  readonly coverage: WorkItemCoverage;
  readonly hints: readonly string[];
  readonly url: string;
}

export interface WorkItemSummary {
  readonly id: number;
  readonly title: string;
  readonly type: string;
  readonly state: string;
  readonly assignedTo: string | null;
  readonly tags: readonly string[];
  readonly changedDate: string | null;
  readonly iterationPath: string;
  readonly parentId: number | null;
  /** Scrum Effort (`Microsoft.VSTS.Scheduling.Effort`); null when unset. */
  readonly effort: number | null;
  readonly hasDescription: boolean;
  readonly hasAcceptanceCriteria: boolean;
  readonly url: string;
}

export type WorkItemLinkKind =
  | 'related'
  | 'predecessor'
  | 'successor'
  | 'duplicate'
  | 'duplicateOf'
  | 'testedBy'
  | 'tests'
  | 'hyperlink';

export interface WorkItemLink {
  readonly kind: WorkItemLinkKind;
  readonly rel: string;
  readonly id: number | null;
  readonly url: string;
  readonly title: string | null;
  readonly comment: string | null;
}

export interface WorkItemSpecContextChild {
  readonly id: number;
  readonly title: string;
  readonly type: string;
  readonly state: string;
  readonly hasAcceptanceCriteria: boolean;
}

export interface WorkItemSpecAttachmentInventory {
  readonly images: readonly WorkItemAttachment[];
  readonly documents: readonly WorkItemAttachment[];
}

export interface WorkItemSpecContext {
  readonly workItem: WorkItem;
  readonly comments: WorkItemCommentsResponse;
  readonly children: readonly WorkItemSpecContextChild[];
  readonly links: readonly WorkItemLink[];
  readonly attachments: WorkItemSpecAttachmentInventory;
  readonly hints: readonly string[];
}

export interface WorkItemFieldRevision {
  readonly revision: number | null;
  readonly changedDate: string | null;
  readonly changedBy: string | null;
  readonly field: 'description' | 'acceptanceCriteria';
  readonly oldMarkdown: string;
  readonly newMarkdown: string;
}

export interface WorkItemFieldRevisionsResponse {
  readonly workItemId: number;
  readonly revisions: readonly WorkItemFieldRevision[];
}

export interface WorkItemStateAge {
  readonly workItemId: number;
  /** ISO timestamp when the item entered its current System.State (best effort). */
  readonly stateEnteredAt: string | null;
  /** Whole calendar days since stateEnteredAt; null when the entered-at time is unknown. */
  readonly daysInState: number | null;
}

export interface WorkItemComment {
  readonly id: number;
  readonly author: string | null;
  readonly createdDate: string | null;
  readonly text: string;
}

export interface WorkItemCommentsResponse {
  readonly workItemId: number;
  readonly totalCount: number;
  readonly hasMore: boolean;
  readonly comments: readonly WorkItemComment[];
}

export interface SearchWorkItemsFilter {
  readonly project?: string;
  readonly titleContains?: string;
  readonly assignedTo?: string;
  readonly type?: string;
  readonly state?: string;
  readonly iteration?: string;
  /** Iteration paths matched with UNDER. Multiple values are OR. Used instead of `iteration` when set. */
  readonly iterationPaths?: readonly string[];
  readonly changedSince?: string;
  readonly top?: number;
  /** Area paths matched with UNDER. Multiple values are OR. */
  readonly areaPaths?: readonly string[];
  /** Work item types. Multiple values are OR. Used instead of `type` when set. */
  readonly types?: readonly string[];
  /** Work item states. Multiple values are OR. Used instead of `state` when set. */
  readonly states?: readonly string[];
  /** Assignee display names. Multiple values are OR. Used instead of `assignedTo` when set. */
  readonly assignees?: readonly string[];
  /** Tag contains. Multiple values are OR. */
  readonly tags?: readonly string[];
  /** Restrict the query to these work item ids. */
  readonly ids?: readonly number[];
}

export interface WorkItemRequestEntry {
  readonly index: number;
  readonly rawValue: string;
  readonly normalizedValue: string;
  readonly parsedId: number | null;
}

export interface MultiWorkItemRequest {
  readonly rawIds: string;
  readonly entries: readonly WorkItemRequestEntry[];
  readonly validUniqueIds: readonly number[];
}

export type WorkItemBatchResultStatus = 'found' | 'invalid' | 'not_found' | 'inaccessible';

export interface WorkItemBatchResultEntry {
  readonly index: number;
  readonly input: string;
  readonly id: number | null;
  readonly status: WorkItemBatchResultStatus;
  readonly workItem: WorkItem | null;
  readonly message: string | null;
}

export interface WorkItemBatchResult {
  readonly requestedCount: number;
  readonly successCount: number;
  readonly issueCount: number;
  readonly results: readonly WorkItemBatchResultEntry[];
}

export interface AzureDevOpsConfig {
  readonly orgUrl: string;
  readonly project: string;
  readonly token: string;
  readonly team?: string;
}

export interface ListWorkItemsFilter {
  readonly project?: string;
  readonly type?: string | null;
  readonly state?: string | null;
  readonly iteration?: string | null;
  readonly top?: number;
}

export type PullRequestSortField = 'mergedDate' | 'pullRequestId';
export type PullRequestSortDirection = 'asc' | 'desc';
export type PullRequestLookupStage = 'needs_refinement' | 'complete';
export type PullRequestLookupIssueStatus = 'invalid' | 'not_found' | 'inaccessible';
export type PullRequestLinkSource = 'requested' | 'child' | 'affectedBy';

export interface WorkItemPullRequestLookupRequest {
  readonly ids: string;
  /** Set false for a direct-only lookup; explicit hierarchy lookups keep the existing child-link behavior. */
  readonly includeChildLinks?: boolean;
  /**
   * When true, also follow direct Affected By / Affects / Dependency links on the
   * requested items and include PRs on those work items (and their children when
   * includeChildLinks is not false). Default false.
   */
  readonly includeAffectedByLinks?: boolean;
  readonly authors?: readonly string[];
  readonly targetBranches?: readonly string[];
  readonly statuses?: readonly string[];
  readonly sortBy?: PullRequestSortField;
  readonly sortDirection?: PullRequestSortDirection;
  readonly confirmUnfiltered?: boolean;
}

export interface PullRequestArtifactReference {
  readonly projectId: string;
  readonly repositoryId: string;
  readonly pullRequestId: number;
  readonly linkedWorkItemId: number;
  readonly requestedAncestorId: number;
  readonly linkSource: PullRequestLinkSource;
}

export interface PullRequestHashes {
  readonly mergeCommit: string | null;
  readonly sourceCommit: string | null;
  readonly targetCommit: string | null;
}

export interface PullRequestCandidate {
  readonly repositoryId: string;
  readonly repositoryName: string | null;
  readonly pullRequestId: number;
  readonly title: string;
  readonly author: string | null;
  readonly authorId: string | null;
  readonly status: string;
  readonly sourceBranch: string;
  readonly targetBranch: string;
  readonly openedDate: string | null;
  readonly mergedDate: string | null;
  readonly url: string;
  readonly hashes: PullRequestHashes;
  readonly relatedWorkItemIds: readonly number[];
  readonly requestedWorkItemIds: readonly number[];
  readonly childWorkItemIds: readonly number[];
  readonly affectedByWorkItemIds: readonly number[];
}

export interface PullRequestFilterFacets {
  readonly authors: readonly string[];
  readonly targetBranches: readonly string[];
  readonly statuses: readonly string[];
  readonly sortFields: readonly PullRequestSortField[];
  readonly totalPullRequests: number;
}

export interface PullRequestLookupIssue {
  readonly workItemId: number | null;
  readonly input: string;
  readonly status: PullRequestLookupIssueStatus;
  readonly message: string;
}

export interface PullRequestCherryPickPlan {
  readonly commitHashes: readonly string[];
  readonly command: string | null;
  readonly skippedPullRequestIds: readonly number[];
}

export interface RefinementQuestion {
  readonly key: 'authors' | 'targetBranches' | 'statuses' | 'sortBy';
  readonly prompt: string;
  readonly options: readonly string[];
  readonly allowSkip: boolean;
  readonly multiSelect: boolean;
}

export interface PullRequestLookupResponse {
  readonly stage: PullRequestLookupStage;
  readonly requestedCount: number;
  readonly candidateTotal: number;
  readonly matchingTotal: number;
  readonly issues: readonly PullRequestLookupIssue[];
  readonly cherryPick: PullRequestCherryPickPlan | null;
  readonly facets: PullRequestFilterFacets | null;
  readonly questions: readonly RefinementQuestion[] | null;
  readonly results: readonly PullRequestCandidate[] | null;
}

export type PullRequestDateField = 'opened' | 'merged';

export interface TeamMember {
  readonly id: string;
  readonly displayName: string;
}

export interface ProjectTeam {
  readonly id: string;
  readonly name: string;
}

export interface AreaModule {
  readonly name: string;
  readonly path: string;
}

export interface PullRequestSearchCriteria {
  readonly workItemIds: string;
  readonly areaPaths: readonly string[];
  readonly types: readonly string[];
  readonly states: readonly string[];
  /** Sprint iteration paths matched with UNDER. Multiple values are OR. */
  readonly iterationPaths: readonly string[];
  readonly assignees: readonly string[];
  readonly tags: string;
  readonly titleContains: string;
  readonly dateField: PullRequestDateField;
  readonly dateFrom: string | null;
  readonly dateTo: string | null;
  readonly authorIds: readonly string[];
  readonly statuses: readonly string[];
}

export interface PullRequestSearchResult {
  readonly results: readonly PullRequestCandidate[];
  readonly issues: readonly PullRequestLookupIssue[];
  readonly truncated: boolean;
  /** Offset for another direct pull-request page. Null/omitted for work-item-derived searches. */
  readonly nextSkip?: number | null;
}

export const WORK_ITEM_TYPE_OPTIONS = ['Product Backlog Item', 'Bug', 'Task'] as const;
export type WorkItemTypeOption = (typeof WORK_ITEM_TYPE_OPTIONS)[number];
export const WORK_ITEM_STATE_OPTIONS = ['New', 'Active', 'Resolved', 'Closed', 'Done'] as const;

/** Defaults applied by `createWorkItem` when optional fields are omitted. */
export const CREATE_WORK_ITEM_DEFAULTS = {
  type: 'Product Backlog Item',
  assignedTo: 'Hanh Nguyen',
  areaPath: 'TDG HRMS\\Employee Management',
  iterationPath: 'TDG HRMS\\Team Sprinter',
} as const satisfies {
  type: WorkItemTypeOption;
  assignedTo: string;
  areaPath: string;
  iterationPath: string;
};

export interface CreateWorkItemInput {
  readonly title: string;
  readonly description?: string;
  readonly type?: WorkItemTypeOption;
  readonly assignedTo?: string;
  readonly areaPath?: string;
  readonly iterationPath?: string;
  readonly tags?: readonly string[];
  readonly priority?: number;
  readonly acceptanceCriteria?: string;
  readonly parentId?: number;
  readonly project?: string;
}
export const PULL_REQUEST_STATUS_OPTIONS = ['active', 'completed', 'abandoned'] as const;
/** Empty Status filter searches these; Abandoned is opt-in via the Status multi-select. */
export const DEFAULT_PULL_REQUEST_SEARCH_STATUSES = ['active', 'completed'] as const;
export const PULL_REQUEST_SEARCH_LIMIT = 200;

export type PullRequestChangeType = 'add' | 'edit' | 'delete' | 'rename' | 'other';
export type PullRequestLineDiffChangeType = 'none' | 'add' | 'delete' | 'edit';
export type PullRequestReviewerVote =
  | 'approved'
  | 'approved_with_suggestions'
  | 'no_vote'
  | 'waiting_for_author'
  | 'rejected'
  | 'unknown';

export interface PullRequestDetailRequest {
  readonly pullRequest: string | number;
  readonly top?: number;
  readonly skip?: number;
  readonly includeContents?: boolean;
}

export interface PullRequestReviewer {
  readonly displayName: string | null;
  readonly vote: PullRequestReviewerVote;
  readonly isRequired: boolean;
}

export interface PullRequestCommitSummary {
  readonly commitId: string;
  readonly comment: string | null;
  readonly author: string | null;
}

export interface PullRequestLineDiffBlock {
  readonly changeType: PullRequestLineDiffChangeType;
  readonly originalLineNumberStart: number | null;
  readonly originalLinesCount: number | null;
  readonly modifiedLineNumberStart: number | null;
  readonly modifiedLinesCount: number | null;
}

export interface PullRequestChangedFile {
  readonly path: string;
  readonly originalPath: string | null;
  readonly changeType: PullRequestChangeType;
  readonly isBinary: boolean;
  readonly omission: string | null;
  readonly truncation: {
    readonly base: boolean;
    readonly current: boolean;
    readonly diff: boolean;
  } | null;
  readonly unifiedDiff: string | null;
  readonly baseContent: string | null;
  readonly currentContent: string | null;
  readonly lineDiffBlocks: readonly PullRequestLineDiffBlock[];
}

export interface PullRequestChangePage {
  readonly totalCount: number;
  readonly returnedCount: number;
  readonly skip: number;
  readonly top: number;
  readonly hasMore: boolean;
  readonly files: readonly PullRequestChangedFile[];
}

export interface PullRequestDetail {
  readonly pullRequestId: number;
  readonly title: string;
  readonly description: string | null;
  readonly status: string;
  readonly author: string | null;
  readonly createdDate: string | null;
  readonly closedDate: string | null;
  readonly sourceBranch: string;
  readonly targetBranch: string;
  readonly url: string;
  readonly projectId: string;
  readonly repositoryId: string;
  readonly repositoryName: string | null;
  readonly hashes: PullRequestHashes;
  readonly reviewers: readonly PullRequestReviewer[];
  readonly commits: readonly PullRequestCommitSummary[];
  readonly workItemIds: readonly number[];
  readonly iterationId: number;
  readonly changes: PullRequestChangePage;
}

export interface WorkItemContextMissingFields {
  readonly description: boolean;
  readonly acceptanceCriteria: boolean;
  readonly reproSteps: boolean;
  readonly imageAttachments: boolean;
}

export interface ImageAttachmentContext {
  readonly attachmentId: string;
  readonly name: string;
  readonly resourceUri: string;
  readonly comment: string | null;
  readonly contentType: string | null;
  readonly size: number | null;
}

export interface WorkItemHierarchyContextEntry {
  readonly workItemId: number;
  readonly depth: number;
  readonly relationToRoot: 'root' | 'descendant';
  readonly title: string;
  readonly type: string;
  readonly state: string;
  readonly parentId: number | null;
  readonly url: string;
  readonly description: string | null;
  readonly reproSteps: string | null;
  readonly acceptanceCriteria: string | null;
  readonly missing: WorkItemContextMissingFields;
  readonly imageAttachments: readonly ImageAttachmentContext[];
}

export interface PullRequestThreadComment {
  readonly id: number;
  readonly author: string | null;
  readonly content: string;
  readonly publishedDate: string | null;
}

export interface PullRequestThread {
  readonly threadId: number;
  readonly status: string;
  readonly filePath: string | null;
  readonly line: number | null;
  readonly comments: readonly PullRequestThreadComment[];
}

export interface PullRequestThreadsRequest {
  readonly pullRequest: string | number;
  readonly status?: string;
}

export interface PullRequestThreadsResponse {
  readonly pullRequestId: number;
  readonly threads: readonly PullRequestThread[];
}

export const PULL_REQUEST_THREAD_STATUS_OPTIONS = [
  'active',
  'fixed',
  'wontfix',
  'closed',
  'bydesign',
  'pending',
] as const;
export type PullRequestThreadStatusOption = (typeof PULL_REQUEST_THREAD_STATUS_OPTIONS)[number];

export interface ReplyToPullRequestThreadRequest {
  readonly pullRequest: string | number;
  readonly threadId: number;
  readonly content: string;
}

export interface ReplyToPullRequestThreadResponse {
  readonly pullRequestId: number;
  readonly threadId: number;
  readonly status: string;
  readonly reply: {
    readonly id: number;
    readonly content: string;
  };
  readonly headCommitId: string | null;
}

export interface UpdatePullRequestThreadStatusRequest {
  readonly pullRequest: string | number;
  readonly threadId: number;
  readonly status: PullRequestThreadStatusOption;
}

export interface UpdatePullRequestThreadStatusResponse {
  readonly pullRequestId: number;
  readonly threadId: number;
  readonly status: string;
  readonly headCommitId: string | null;
}

export interface CreatePullRequestThreadRequest {
  readonly pullRequest: string | number;
  readonly content: string;
  readonly filePath?: string;
  readonly line?: number;
  readonly status?: PullRequestThreadStatusOption;
}

export interface CreatePullRequestThreadResponse {
  readonly pullRequestId: number;
  readonly threadId: number;
  readonly status: string;
  readonly comment: {
    readonly id: number;
    readonly content: string;
  };
  readonly filePath: string | null;
  readonly line: number | null;
  readonly headCommitId: string | null;
}

export interface ListPullRequestsFilter {
  readonly repositoryId?: string;
  readonly sourceRefName?: string;
  readonly targetRefName?: string;
  readonly status?: string;
  readonly top?: number;
}

export interface ListPullRequestsResult {
  readonly results: readonly PullRequestCandidate[];
  readonly truncated: boolean;
}

export interface CreatePullRequestInput {
  readonly repository: string;
  readonly sourceBranch: string;
  readonly targetBranch: string;
  readonly title: string;
  readonly description?: string;
  readonly workItemIds?: readonly number[];
}

export interface CreatePullRequestResult {
  readonly pullRequestId: number;
  readonly url: string;
  readonly title: string;
  readonly sourceBranch: string;
  readonly targetBranch: string;
  readonly repositoryId: string;
  readonly repositoryName: string | null;
  readonly status: string;
}

export interface PullRequestReviewerUpdate {
  /** Azure DevOps identity GUID when already known. */
  readonly id?: string;
  /** Display name used with searchIdentities when id is omitted. */
  readonly displayName?: string;
  /** Email / unique name used with searchIdentities when id is omitted. */
  readonly email?: string;
  readonly isRequired: boolean;
}

export interface UpdatePullRequestReviewersInput {
  readonly pullRequest: string | number;
  readonly reviewers: readonly PullRequestReviewerUpdate[];
}

export interface UpdatePullRequestReviewersResult {
  readonly pullRequestId: number;
  readonly reviewers: readonly PullRequestReviewer[];
}

export type WorkItemStateOption = (typeof WORK_ITEM_STATE_OPTIONS)[number];

export interface UpdateWorkItemInput {
  readonly id: number;
  readonly title?: string;
  readonly state?: string;
  readonly assignedTo?: string;
  readonly areaPath?: string;
  readonly iterationPath?: string;
  readonly tags?: readonly string[];
  readonly priority?: number;
  readonly description?: string;
  readonly acceptanceCriteria?: string;
  readonly project?: string;
}

export interface AddWorkItemCommentResult {
  readonly workItemId: number;
  readonly commentId: number;
  readonly text: string;
}

export type UpdateWorkItemCommentResult = AddWorkItemCommentResult;

export interface DeleteWorkItemCommentResult {
  readonly workItemId: number;
  readonly commentId: number;
  readonly deleted: true;
}

export interface WorkItemHierarchyContextOmission {
  readonly kind: 'work_item' | 'attachment';
  readonly workItemId: number;
  readonly attachmentId: string | null;
  readonly status: 'not_found' | 'inaccessible' | 'metadata_unavailable';
  readonly message: string;
}

export interface WorkItemHierarchyContextResponse {
  readonly rootWorkItemId: number;
  readonly includedWorkItemCount: number;
  readonly omittedCount: number;
  readonly items: readonly WorkItemHierarchyContextEntry[];
  readonly omissions: readonly WorkItemHierarchyContextOmission[];
}

export type TeamIterationTimeframe = 'past' | 'current' | 'future';

export interface TeamIteration {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly timeFrame: TeamIterationTimeframe | null;
  readonly startDate: string | null;
  readonly finishDate: string | null;
}

export interface TaskboardColumnMapping {
  readonly workItemType: string;
  readonly state: string;
}

export interface TaskboardColumn {
  readonly id: string;
  readonly name: string;
  readonly order: number;
  readonly mappings: readonly TaskboardColumnMapping[];
}

export interface TaskboardWorkItemColumn {
  readonly workItemId: number;
  readonly columnId: string;
}
