import { getAllPosts } from "@/lib/content/load";
import { toSearchDocuments } from "@/lib/search/documents";

export const dynamic = "force-static";

export function GET(): Response {
  return Response.json(toSearchDocuments(getAllPosts()));
}
