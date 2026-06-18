/** A single HTTP response header applied to every route. */
export interface SecurityHeader {
  readonly key: string;
  readonly value: string;
}

/** HSTS max-age: two years, the value the preload list expects. */
const HSTS_MAX_AGE_SECONDS = 63_072_000;

/**
 * Baseline security response headers applied to all routes (Phase G hardening).
 * Conservative on purpose: no Content-Security-Policy here, since a correct CSP
 * needs per-app tuning and a wrong one breaks the page silently. HSTS is inert
 * over plain HTTP (browsers honor it only on HTTPS), so it is safe in local dev.
 */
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
];
