/** A single HTTP response header applied to every route. */
export interface SecurityHeader {
  readonly key: string;
  readonly value: string;
}

/** HSTS max-age: two years, the value the preload list expects. */
const HSTS_MAX_AGE_SECONDS = 63_072_000;

/**
 * Report-Only on purpose. Enforcing `script-src 'self'` blocks the inline
 * scripts the App Router uses to hydrate, and a nonce would force every page
 * to be dynamic. There is no report endpoint: violations stay in the browser.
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
].join("; ");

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
];
