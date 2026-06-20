import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/modules/auth/services/constants";
import { verifySession } from "@/modules/auth/services/jwt";

/**
 * Defense-in-depth guard for `/admin` (Next Proxy — the Next 16 successor to
 * Middleware). The admin layout already redirects non-admins server-side; this
 * rejects them one layer earlier — before the protected segment renders — so a
 * missing/invalid session or a non-admin role never reaches admin code.
 * Verification reuses the same `jose` JWT check as the rest of the app
 * (edge-compatible). Anything that is not an admin session is sent to `/login`.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  // Guard only top-level document navigations. Server Actions (POST), RSC data
  // fetches, and prefetches already enforce admin access in their handlers;
  // intercepting them here is unnecessary and breaks Server Action dispatch.
  if (request.headers.get("sec-fetch-dest") !== "document") {
    return NextResponse.next();
  }
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const claims = token ? await verifySession(token) : null;
  if (claims?.role === "admin") {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

/** Run only on the admin area (and its subpaths). */
export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
