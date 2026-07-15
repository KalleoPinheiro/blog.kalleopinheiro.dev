import type { NextRequest } from "next/server";
import { requireAdminSession } from "@/modules/auth/services/session";
import { handleCmsRequest } from "@/modules/cms/api/cms.controller";
import type { CmsUser } from "@/modules/cms/domain/document.types";
import { getCmsInstance } from "@/modules/cms/instance";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ segments?: string[] }> };

/** The blog-admin session acts as the `_admin` super-actor of the CMS. */
async function resolveFallbackUser(): Promise<CmsUser | null> {
  const session = await requireAdminSession();
  if (!session) {
    return null;
  }
  return { id: session.sub, collection: "_admin", email: session.email };
}

async function handle(
  request: NextRequest,
  context: RouteContext,
): Promise<Response> {
  const { segments = [] } = await context.params;
  const fallbackUser = await resolveFallbackUser();
  return handleCmsRequest(getCmsInstance(), request, segments, {
    fallbackUser,
  });
}

export {
  handle as GET,
  handle as POST,
  handle as PATCH,
  handle as PUT,
  handle as DELETE,
};
