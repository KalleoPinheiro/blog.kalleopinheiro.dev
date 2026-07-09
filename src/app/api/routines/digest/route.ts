import { dailyDigestSchema } from "@/modules/notifications/domain/daily-digest.schema";
import { notifyDailyDigest } from "@/modules/notifications/services/notify";
import { runRoutinePost } from "@/modules/routines/api/routine-post";

export const dynamic = "force-dynamic";

/**
 * Daily-digest endpoint (spec 008 §3). Bearer-authenticated and idempotent per
 * `Idempotency-Key`; the ideate routine posts the day's created proposals here
 * and the app relays them to Telegram server-side (the bot credentials live in
 * the deployment env, not in the scheduler). Delivery is best-effort and never
 * throws (G6), so the response is 202 regardless of the Telegram outcome.
 */
export async function POST(request: Request): Promise<Response> {
  return runRoutinePost(request, {
    route: "/api/routines/digest",
    schema: dailyDigestSchema,
    handle: async (data) => {
      await notifyDailyDigest(data.items);
      return {
        status: 202,
        body: { success: true, data: { accepted: data.items.length } },
      };
    },
  });
}
