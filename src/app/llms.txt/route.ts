import { buildLlmsTxt } from "@/lib/content/llms";
import { getAllPosts } from "@/lib/content/load";
import { site } from "@/lib/site";

export const dynamic = "force-static";

export function GET(): Response {
  const body = buildLlmsTxt(getAllPosts(), site);
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      Link: '</llms.txt>; rel="describedby"',
    },
  });
}
