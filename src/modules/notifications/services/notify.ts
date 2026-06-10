/** What a new submission notification carries to the admin (G6). */
export interface NewSubmissionSummary {
  readonly kind: "proposal" | "draft";
  readonly id: string;
  readonly title: string;
}

/**
 * Best-effort admin notification on a new proposal/draft (spec §5.2 G6).
 *
 * Stub: the real in-process web-push dispatch (§5.3) lands in a later phase.
 * It is invoked post-commit and treated as fire-and-forget by callers — a
 * failure must never fail the submission — so this never throws today.
 */
export async function notifyNewSubmission(
  _summary: NewSubmissionSummary,
): Promise<void> {
  // no-op until the web-push sender is implemented
}

/** What a draft-published notification carries (cover-image + social stubs). */
export interface DraftPublishedSummary {
  readonly postId: string;
  readonly title: string;
  readonly slug: string;
}

/**
 * Best-effort post-publish notification (cover-image generation + LinkedIn).
 *
 * Stub: real implementations land in later phases. Fire-and-forget by callers.
 */
export async function notifyDraftPublished(
  _summary: DraftPublishedSummary,
): Promise<void> {
  // no-op until cover-image and LinkedIn senders are implemented
}
