import type { RawItemPayload } from "./routines-client";

/**
 * A discovery source for the Ingest routine (gaps-and-roadmap Phase D —
 * multi-source ingestion). Each source encapsulates its own fetching/mapping
 * and yields ready-to-ingest {@link RawItemPayload}s, so `runIngest` is
 * source-agnostic: RSS feeds, dev.to, and future sources all implement this one
 * interface. Injectable for tests (no source touches the wire on its own).
 */
export interface ItemSource {
  /** Stable label for logging (e.g. the feed URL or `dev.to (tag)`). */
  readonly label: string;
  /** Fetches this source and maps its entries to ingest payloads. */
  discover(): Promise<RawItemPayload[]>;
}
