import { z } from "zod";

/** One digest entry: a created proposal plus its source article (spec 008 §3). */
export const dailyDigestItemSchema = z.object({
  proposalId: z.uuid(),
  title: z.string().min(1),
  sourceUrl: z.url(),
});

/**
 * Payload accepted by `POST /api/routines/digest`. Sized for the daily
 * proposal cap (spec 008 §2, default 3) with headroom for a raised
 * `ROUTINE_DAILY_PROPOSAL_CAP`, so a config change never silently drops the
 * digest.
 */
export const dailyDigestSchema = z.object({
  items: z.array(dailyDigestItemSchema).min(1).max(10),
});

/** A validated daily-digest payload. */
export type DailyDigestPayload = z.infer<typeof dailyDigestSchema>;
