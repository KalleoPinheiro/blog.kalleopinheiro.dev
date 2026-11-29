import { buildRobotsTxt } from "@/lib/content/robots-txt";
import { site } from "@/lib/site";

export const dynamic = "force-static";

export function GET(): Response {
  return new Response(buildRobotsTxt(site.url), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
