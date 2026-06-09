/** RFC 3986 unreserved characters — safe to percent-decode. */
const UNRESERVED = /^[A-Za-z0-9\-._~]$/;

/** Tracking query params dropped during canonicalization. */
const TRACKING_PREFIXES = ["utm_", "mc_"];
const TRACKING_EXACT = new Set(["gclid", "fbclid", "ref"]);

function isTracking(key: string): boolean {
  return (
    TRACKING_EXACT.has(key) ||
    TRACKING_PREFIXES.some((prefix) => key.startsWith(prefix))
  );
}

/** Decode unreserved percent-escapes; uppercase the hex of the rest. */
function normalizePercentEncoding(segment: string): string {
  return segment.replace(/%[0-9a-fA-F]{2}/g, (match) => {
    const char = String.fromCharCode(Number.parseInt(match.slice(1), 16));
    return UNRESERVED.test(char) ? char : match.toUpperCase();
  });
}

/**
 * Deterministically canonicalizes a source URL so the same logical content
 * yields one stable dedup key (spec §1.1). Steps, in order:
 *  1. lowercase scheme; reject anything other than http/https;
 *  2. IDNA/Punycode + lowercase the host (handled by WHATWG URL);
 *  3. drop the default port (:80/:443), keep any other;
 *  4. remove the fragment;
 *  5. percent-decode unreserved chars, uppercase remaining percent-encoding;
 *  6. normalize the path and strip a single trailing slash (except root);
 *  7. remove tracking params (utm_*, gclid, fbclid, ref, mc_*) and sort the rest.
 *
 * Throws on an invalid URL or an unsupported scheme.
 */
export function canonicalizeSourceUrl(raw: string): string {
  const url = new URL(raw);

  const scheme = url.protocol.toLowerCase();
  if (scheme !== "http:" && scheme !== "https:") {
    throw new Error(`canonicalizeSourceUrl: unsupported scheme "${scheme}"`);
  }
  url.protocol = scheme;
  url.hash = "";

  let path = normalizePercentEncoding(url.pathname);
  if (path.length > 1 && path.endsWith("/")) {
    path = path.replace(/\/+$/, "");
  }
  url.pathname = path;

  const params = url.searchParams;
  for (const key of [...params.keys()]) {
    if (isTracking(key)) {
      params.delete(key);
    }
  }
  params.sort();
  url.search = params.toString();

  return url.toString();
}
