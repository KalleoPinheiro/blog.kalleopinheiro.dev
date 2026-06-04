import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/modules/auth/services/constants";
import { verifySession } from "@/modules/auth/services/jwt";

/**
 * Next.js 16 proxy (formerly middleware, nodejs runtime). Gates the /admin area:
 * requires a valid session JWT with the admin role, otherwise redirects to login.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const claims = token ? await verifySession(token) : null;

  if (!claims || claims.role !== "admin") {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
