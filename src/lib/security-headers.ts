/** A single HTTP response header applied to every route. */
export interface SecurityHeader {
  readonly key: string;
  readonly value: string;
}

/** HSTS max-age: two years, the value the preload list expects. */
const HSTS_MAX_AGE_SECONDS = 63_072_000;

/**
 * Stays Report-Only. Enforcing `script-src 'self'` blocks the inline scripts
 * the App Router injects to hydrate, and a per-request nonce forces every
 * page off `force-static`. That trade-off is not worth a static blog: a
 * violation must not take the site down.
 *
 * Reports go to `/csp-report` on this origin (`report-uri` and `report-to`).
 * The route answers 204 and drops the body, so nothing depends on a paid
 * collector. The browser still shows the violation in its own console.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "report-uri /csp-report",
  "report-to csp-endpoint",
].join("; ");

/** Discards a CSP report. The body is not read and not stored. */
export function discardCspReport(): Response {
  return new Response(null, { status: 204 });
}

export const securityHeaders: ReadonlyArray<SecurityHeader> = [
  {
    key: "Strict-Transport-Security",
    value: `max-age=${HSTS_MAX_AGE_SECONDS}; includeSubDomains; preload`,
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: CONTENT_SECURITY_POLICY,
  },
  {
    key: "Reporting-Endpoints",
    value: 'csp-endpoint="/csp-report"',
  },
];
