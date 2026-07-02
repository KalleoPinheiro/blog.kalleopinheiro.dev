/**
 * Same-origin guard for cookie-authenticated POST routes (spec S3). `SameSite=Lax`
 * blocks cross-site form submissions but not `fetch`/`XMLHttpRequest`, so a
 * cookie-only route still needs an explicit Origin check against CSRF.
 *
 * Prefers `Origin` (sent on every cross-origin and most same-origin fetches);
 * falls back to `Sec-Fetch-Site: same-origin` when `Origin` is absent (e.g. a
 * same-origin navigation-adjacent request some browsers omit it on). No
 * `Origin` and no `Sec-Fetch-Site` fails closed — treated as cross-site.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin !== null) {
    try {
      return new URL(origin).host === request.headers.get("host");
    } catch {
      return false;
    }
  }
  return request.headers.get("sec-fetch-site") === "same-origin";
}
