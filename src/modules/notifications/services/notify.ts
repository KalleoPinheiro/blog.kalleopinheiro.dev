import { getUserRepository } from "@/modules/auth/data/user.repository";
import { getPushSubscriptionRepository } from "@/modules/curation/data/push-subscription.repository";
import {
  isPushConfigured,
  type PushPayload,
  sendPush,
} from "./web-push.service";

/** The single admin's email — mirrors the seed default (seed.ts). */
function adminEmail(): string {
  return process.env.AUTH_ADMIN_EMAIL ?? "admin@blog.dev";
}

/**
 * Fans a push payload out to every subscription of the single admin
 * (best-effort, spec §5.3 / G6). Sends in parallel and prunes any subscription
 * the push service reports as `gone` (404/410). Skips the database lookups
 * entirely when VAPID is not configured. Never throws: a repository or push
 * failure must not fail the caller, and `allSettled` keeps one device's failure
 * from aborting delivery to the others.
 */
async function pushToAdmin(payload: PushPayload): Promise<void> {
  if (!isPushConfigured()) {
    return;
  }
  try {
    const admin = await getUserRepository().findByEmail(adminEmail());
    if (!admin) {
      return;
    }
    const repo = getPushSubscriptionRepository();
    const subscriptions = await repo.findByUserId(admin.id);
    await Promise.allSettled(
      subscriptions.map(async (subscription) => {
        const outcome = await sendPush(subscription, payload);
        if (outcome.status === "gone") {
          await repo.removeByEndpoint(subscription.endpoint);
        }
      }),
    );
  } catch {
    // best-effort (G6): a lookup/push failure must never fail the submission
  }
}

/** What a new submission notification carries to the admin (G6). */
export interface NewSubmissionSummary {
  readonly kind: "proposal" | "draft";
  readonly id: string;
  readonly title: string;
}

/**
 * Best-effort admin notification on a new proposal/draft (spec §5.2 G6). Pushes
 * to the admin's devices; invoked post-commit and treated as fire-and-forget by
 * callers — a delivery failure never fails the submission.
 */
export async function notifyNewSubmission(
  summary: NewSubmissionSummary,
): Promise<void> {
  await pushToAdmin({
    title: summary.kind === "proposal" ? "Nova proposta" : "Novo rascunho",
    body: summary.title,
    url: "/admin/curation",
  });
}

/** What a draft-published notification carries. */
export interface DraftPublishedSummary {
  readonly postId: string;
  readonly title: string;
  readonly slug: string;
}

/**
 * Best-effort notification when a draft is published (spec §5.3). Pushes the
 * live post link to the admin; fire-and-forget by callers.
 */
export async function notifyDraftPublished(
  summary: DraftPublishedSummary,
): Promise<void> {
  await pushToAdmin({
    title: "Post publicado",
    body: summary.title,
    url: `/posts/${summary.slug}`,
  });
}
