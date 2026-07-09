import { getUserRepository } from "@/modules/auth/data/user.repository";
import { getPushSubscriptionRepository } from "@/modules/curation/data/push-subscription.repository";
import { logger } from "@/modules/shared/logging/logger";
import {
  isTelegramConfigured,
  sendTelegram,
  sendTelegramMessage,
  siteOrigin,
} from "./telegram.service";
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
 * from aborting delivery to the others. Each fan-out logs a structured tally
 * (Phase F observability) so delivery health is visible instead of silent.
 *
 * Returns the count of messages the push service accepted, so the caller can
 * decide whether the Telegram fallback is needed.
 */
async function pushViaWebPush(payload: PushPayload): Promise<number> {
  if (!isPushConfigured()) {
    return 0;
  }
  try {
    const admin = await getUserRepository().findByEmail(adminEmail());
    if (!admin) {
      return 0;
    }
    const repo = getPushSubscriptionRepository();
    const subscriptions = await repo.findByUserId(admin.id);
    const results = await Promise.allSettled(
      subscriptions.map(async (subscription) => {
        const outcome = await sendPush(subscription, payload);
        if (outcome.status === "gone") {
          await repo.removeByEndpoint(subscription.endpoint);
        }
        return outcome.status;
      }),
    );

    const tally = { sent: 0, gone: 0, error: 0 };
    for (const result of results) {
      if (result.status === "fulfilled") {
        tally[result.value] += 1;
      } else {
        // A rejection here is a prune failure (removeByEndpoint), not a send.
        tally.error += 1;
      }
    }
    logger.info(
      { scope: "push-delivery", total: subscriptions.length, ...tally },
      "admin push fan-out complete",
    );
    return tally.sent;
  } catch (err) {
    // Best-effort (G6): a lookup/push failure must never fail the submission —
    // but log it so the failure is observable rather than silently swallowed.
    logger.error({ scope: "push-delivery", err }, "admin push fan-out failed");
    return 0;
  }
}

/**
 * Telegram fallback (best-effort): delivers the same payload to the admin's
 * Telegram chat when Web Push reached no device. No-op when Telegram is not
 * configured. Never throws — the outcome is only logged for observability.
 */
async function pushViaTelegram(payload: PushPayload): Promise<void> {
  if (!isTelegramConfigured()) {
    return;
  }
  const outcome = await sendTelegram(payload);
  logger.info(
    { scope: "telegram-delivery", status: outcome.status },
    "admin telegram fallback complete",
  );
}

/** Delivery tuning for {@link pushToAdmin}. */
interface PushToAdminOptions {
  /**
   * Whether Telegram may back up an undelivered push (default true). Proposals
   * opt out (spec 008 §3): their Telegram surface is the daily digest, so a
   * push-less admin gets one digest instead of one fallback per proposal.
   */
  readonly telegramFallback?: boolean;
}

/**
 * Delivers an admin notification (best-effort, spec §5.3 / G6). Web Push is the
 * primary channel; when it reaches no device — VAPID unconfigured, no
 * subscriptions, or every send failed — the payload falls back to Telegram so a
 * solo admin without a registered device still gets notified. Never throws.
 */
async function pushToAdmin(
  payload: PushPayload,
  options?: PushToAdminOptions,
): Promise<void> {
  const delivered = await pushViaWebPush(payload);
  if (delivered === 0 && (options?.telegramFallback ?? true)) {
    await pushViaTelegram(payload);
  }
}

/** What a new submission notification carries to the admin (G6). */
export interface NewSubmissionSummary {
  readonly kind: "proposal" | "draft";
  readonly id: string;
  readonly title: string;
}

/** Deep-link to the review screen for a submission (Phase E). */
function reviewUrl(summary: NewSubmissionSummary): string {
  const segment = summary.kind === "proposal" ? "proposals" : "drafts";
  return `/admin/curation/${segment}/${summary.id}`;
}

/**
 * The one-tap action buttons for a submission (Phase E). A proposal can be
 * approved or rejected from the notification; a draft only approved (reject is
 * not a draft transition — see `applyNotificationAction`). Note-bearing
 * transitions (revision/edit requests) stay in the admin UI.
 */
function reviewActions(summary: NewSubmissionSummary): PushPayload["actions"] {
  if (summary.kind === "proposal") {
    return [
      { action: "approve", title: "Aprovar" },
      { action: "reject", title: "Rejeitar" },
    ];
  }
  return [{ action: "approve", title: "Aprovar" }];
}

/**
 * Best-effort admin notification on a new proposal/draft (spec §5.2 G6). Pushes
 * to the admin's devices; invoked post-commit and treated as fire-and-forget by
 * callers — a delivery failure never fails the submission.
 *
 * Carries Phase E action metadata: a deep-link to the item's review screen plus
 * the note-free action buttons, so the admin can approve/reject from the
 * notification itself (handled by the service worker → action endpoint).
 */
export async function notifyNewSubmission(
  summary: NewSubmissionSummary,
): Promise<void> {
  await pushToAdmin(
    {
      title: summary.kind === "proposal" ? "Nova proposta" : "Novo rascunho",
      body: summary.title,
      url: reviewUrl(summary),
      kind: summary.kind,
      id: summary.id,
      actions: reviewActions(summary),
    },
    // Proposals reach Telegram through the daily digest (spec 008 §3), not
    // one fallback message each; drafts keep the fallback.
    { telegramFallback: summary.kind !== "proposal" },
  );
}

/** One entry of the daily Telegram digest (spec 008 §3). */
export interface DailyDigestItem {
  readonly proposalId: string;
  readonly title: string;
  readonly sourceUrl: string;
}

/**
 * Renders the pt-BR daily digest: one block per proposal with its title, the
 * source article link, and — when `SITE_URL` is set — an absolute deep link to
 * the review screen (a relative path would be unusable inside Telegram).
 */
function buildDigestMessage(items: readonly DailyDigestItem[]): string {
  const origin = siteOrigin();
  const lines = [`Temas de hoje (${items.length}):`];
  items.forEach((item, index) => {
    lines.push("", `${index + 1}. ${item.title}`, `Fonte: ${item.sourceUrl}`);
    if (origin) {
      lines.push(
        `Revisar: ${origin}/admin/curation/proposals/${item.proposalId}`,
      );
    }
  });
  return lines.join("\n");
}

/**
 * Sends the day's proposal digest straight to Telegram (spec 008 §3). Unlike
 * the per-event notifications, this is NOT gated by Web Push delivery — the
 * digest is the owner's reliable daily summary, so it goes out whenever
 * Telegram is configured. Best-effort and never throws (G6): a no-op when
 * Telegram is unconfigured or `items` is empty, and the outcome is only
 * logged.
 */
export async function notifyDailyDigest(
  items: readonly DailyDigestItem[],
): Promise<void> {
  if (items.length === 0) {
    return;
  }
  if (!isTelegramConfigured()) {
    logger.info(
      { scope: "telegram-delivery", kind: "daily-digest" },
      "daily digest skipped: telegram not configured",
    );
    return;
  }
  const outcome = await sendTelegramMessage(buildDigestMessage(items));
  logger.info(
    {
      scope: "telegram-delivery",
      kind: "daily-digest",
      items: items.length,
      status: outcome.status,
    },
    "daily digest delivery complete",
  );
}

/** What a routine-failing alert carries to the admin (Phase F). */
export interface RoutineFailingSummary {
  readonly routine: string;
  readonly consecutiveFailures: number;
}

/**
 * Best-effort alert when a scheduled routine has failed N times in a row
 * (Phase F). Pushes to the admin so a silently broken pipeline surfaces;
 * fire-and-forget — a delivery failure never affects the routine.
 */
export async function notifyRoutineFailing(
  summary: RoutineFailingSummary,
): Promise<void> {
  await pushToAdmin({
    title: "Rotina falhando",
    body: `A rotina "${summary.routine}" falhou ${summary.consecutiveFailures}x seguidas.`,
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
