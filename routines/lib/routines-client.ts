import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  createProposalSchema,
  type proposalStatusSchema,
} from "@/modules/curation/domain/proposal.schema";
import {
  createRawItemSchema,
  type rawItemSchema,
  type rawItemStatusSchema,
} from "@/modules/curation/domain/raw-item.schema";

/** Payload accepted by `POST /api/routines/raw-items` (reused server schema). */
export type RawItemPayload = z.infer<typeof createRawItemSchema>;

/** A fully persisted RawItem as returned by the read endpoint. */
export type RawItem = z.infer<typeof rawItemSchema>;

/** RawItem lifecycle status used to filter the read endpoint. */
export type RawItemStatus = z.infer<typeof rawItemStatusSchema>;

/** Payload accepted by `POST /api/routines/proposals` (reused server schema). */
export type ProposalPayload = z.infer<typeof createProposalSchema>;

/** Proposal lifecycle status used to filter the read endpoint. */
export type ProposalStatus = z.infer<typeof proposalStatusSchema>;

/** Minimal `fetch` surface, injectable so tests never touch the network. */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/** Per-client wiring (spec §5.2: Bearer + `Idempotency-Key` on every POST). */
export interface RoutinesClientOptions {
  readonly baseUrl: string;
  readonly apiKey: string;
  /** Defaults to the global `fetch`. */
  readonly fetch?: FetchLike;
  /** Idempotency-Key generator; defaults to a random UUID per call. */
  readonly idempotencyKey?: () => string;
}

/** Outcome of ingesting a single raw item. */
export interface IngestRawItemResult {
  readonly status: number;
  /** `201` — a new raw item row was created. */
  readonly created: boolean;
  /** `200` — the canonical `sourceUrl` was already ingested (dedup no-op). */
  readonly deduplicated: boolean;
  /** The response envelope's `data` field. */
  readonly data: unknown;
}

/** Outcome of submitting an ideation proposal. */
export interface SubmitProposalResult {
  readonly status: number;
  /** `201` — the proposal was created and its source RawItem consumed. */
  readonly created: boolean;
  /**
   * `409` — the source RawItem was no longer `queued` (already consumed by a
   * concurrent ideate run, G2). Surfaced rather than thrown so the routine can
   * skip it and move on instead of aborting the batch.
   */
  readonly conflict: boolean;
  /** The response envelope's `data` field (the created proposal on `201`). */
  readonly data: unknown;
}

/** Raised when a routine endpoint answers with a non-2xx status. */
export class RoutinesApiError extends Error {
  constructor(
    readonly status: number,
    readonly route: string,
    readonly body: unknown,
  ) {
    super(`Routine request to ${route} failed with status ${status}`);
    this.name = "RoutinesApiError";
  }
}

/** Typed client over the Bearer-guarded routine endpoints. */
export interface RoutinesClient {
  /** Submits a discovered raw item to `POST /api/routines/raw-items`. */
  ingestRawItem(payload: RawItemPayload): Promise<IngestRawItemResult>;
  /** Lists raw items from `GET /api/routines/raw-items`, optionally by status. */
  listRawItems(status?: RawItemStatus): Promise<RawItem[]>;
  /** Submits an ideation proposal to `POST /api/routines/proposals`. */
  submitProposal(payload: ProposalPayload): Promise<SubmitProposalResult>;
}

interface Envelope {
  readonly success?: boolean;
  readonly data?: unknown;
}

function isDeduplicated(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { deduplicated?: unknown }).deduplicated === true
  );
}

/**
 * Builds a {@link RoutinesClient}. Every request carries the Bearer token and a
 * fresh `Idempotency-Key`, so a re-delivered cron tick replays rather than
 * duplicates (spec §5.2 G4). The outgoing payload is validated against the
 * server schema first, so a malformed item fails locally instead of round-trips.
 */
export function createRoutinesClient(
  options: RoutinesClientOptions,
): RoutinesClient {
  const doFetch = options.fetch ?? (globalThis.fetch as FetchLike);
  const newKey = options.idempotencyKey ?? randomUUID;

  async function post(route: string, payload: unknown): Promise<Response> {
    return doFetch(`${options.baseUrl}${route}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${options.apiKey}`,
        "idempotency-key": newKey(),
      },
      body: JSON.stringify(payload),
    });
  }

  async function get(route: string): Promise<Response> {
    return doFetch(`${options.baseUrl}${route}`, {
      method: "GET",
      headers: { authorization: `Bearer ${options.apiKey}` },
    });
  }

  return {
    async ingestRawItem(payload) {
      const parsed = createRawItemSchema.parse(payload);
      const route = "/api/routines/raw-items";
      const response = await post(route, parsed);

      const envelope = (await response
        .json()
        .catch(() => null)) as Envelope | null;

      if (!response.ok) {
        throw new RoutinesApiError(response.status, route, envelope);
      }

      const created = response.status === 201;
      const deduplicated =
        response.status === 200 && isDeduplicated(envelope?.data);

      // The endpoint only ever answers 201 (created) or 200 (dedup no-op). Any
      // other 2xx is unexpected — surface it so runIngest counts it as a
      // failure instead of silently dropping the item.
      if (!created && !deduplicated) {
        throw new RoutinesApiError(response.status, route, envelope);
      }

      return {
        status: response.status,
        created,
        deduplicated,
        data: envelope?.data,
      };
    },

    async listRawItems(status) {
      const route = status
        ? `/api/routines/raw-items?status=${encodeURIComponent(status)}`
        : "/api/routines/raw-items";
      const response = await get(route);
      const envelope = (await response
        .json()
        .catch(() => null)) as Envelope | null;

      if (!response.ok) {
        throw new RoutinesApiError(response.status, route, envelope);
      }
      return Array.isArray(envelope?.data) ? (envelope.data as RawItem[]) : [];
    },

    async submitProposal(payload) {
      const parsed = createProposalSchema.parse(payload);
      const route = "/api/routines/proposals";
      const response = await post(route, parsed);
      const envelope = (await response
        .json()
        .catch(() => null)) as Envelope | null;

      // A 409 means the source RawItem is no longer queued (G2 compare-and-set).
      // That's an expected skip, not a failure — report it instead of throwing.
      if (response.status === 409) {
        return {
          status: 409,
          created: false,
          conflict: true,
          data: envelope?.data,
        };
      }

      if (response.status !== 201) {
        throw new RoutinesApiError(response.status, route, envelope);
      }

      return {
        status: 201,
        created: true,
        conflict: false,
        data: envelope?.data,
      };
    },
  };
}
