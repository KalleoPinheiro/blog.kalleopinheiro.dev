import type { Healthcheck } from "@/modules/posts/domain/post.types";

export const dynamic = "force-dynamic";

export function GET(): Response {
  const payload: Healthcheck = {
    status: "ok",
    uptimeSeconds: process.uptime(),
    timestamp: new Date().toISOString(),
  };
  return Response.json(payload);
}
