import { createHash } from "node:crypto";

/** The components hashed into a request fingerprint (spec §5.2). */
export interface RequestFingerprintInput {
  readonly method: string;
  readonly route: string;
  readonly payload: unknown;
  readonly authScope: string;
}

function compareKeys(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

/**
 * Deterministic JSON: object keys sorted recursively and `undefined` dropped,
 * so two payloads that differ only in property order hash identically.
 */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort((x, y) => compareKeys(x[0], y[0]))
    .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`);
  return `{${entries.join(",")}}`;
}

/**
 * Computes the deterministic request fingerprint = `SHA-256(method + route +
 * canonical payload + auth scope)` (spec §5.2). A re-delivery of the same
 * logical operation hashes identically; a key reused for a different request
 * yields a different hash and is rejected (409).
 */
export function computeRequestFingerprint(
  input: RequestFingerprintInput,
): string {
  const canonical = [
    input.method.toUpperCase(),
    input.route,
    stableStringify(input.payload),
    input.authScope,
  ].join("\n");
  return createHash("sha256").update(canonical).digest("hex");
}
