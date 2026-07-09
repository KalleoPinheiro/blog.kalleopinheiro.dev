import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  createDraftSchema,
  type draftStatusSchema,
} from "@/modules/curation/domain/draft.schema";
import {
  createProposalSchema,
  type proposalSchema,
  type proposalStatusSchema,
} from "@/modules/curation/domain/proposal.schema";
import {
  createRawItemSchema,
  type rawItemSchema,
  type rawItemStatusSchema,
} from "@/modules/curation/domain/raw-item.schema";
import {
  type DailyDigestPayload,
  dailyDigestSchema,
} from "@/modules/notifications/domain/daily-digest.schema";
import {
  type RoutineName,
  type RoutineRunStatus,
  reportRoutineRunSchema,
} from "@/modules/routines/health/routine-run.schema";

export type { DailyDigestPayload };

/** Payload accepted by `POST /api/routines/raw-items` (reused server schema). */
export type RawItemPayload = z.infer<typeof createRawItemSchema>;

/** A fully persisted RawItem as returned by the read endpoint. */
export type RawItem = z.infer<typeof rawItemSchema>;

/** RawItem lifecycle status used to filter the read endpoint. */
export type RawItemStatus = z.infer<typeof rawItemStatusSchema>;

/** Payload accepted by `POST /api/routines/proposals` (reused server schema). */
export type ProposalPayload = z.infer<typeof createProposalSchema>;

/** A fully persisted Proposal as returned by the read endpoint. */
export type Proposal = z.infer<typeof proposalSchema>;

/** Proposal lifecycle status used to filter the read endpoint. */
export type ProposalStatus = z.infer<typeof proposalStatusSchema>;

/** Payload accepted by `POST /api/routines/drafts` (reused server schema). */
export type DraftPayload = z.infer<typeof createDraftSchema>;

/** Draft lifecycle status (reused server schema). */
export type DraftStatus = z.infer<typeof draftStatusSchema>;

/** A routine name reported to `POST /api/routines/runs` (reused server schema). */
export type { RoutineName, RoutineRunStatus };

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

/**
 * Outcome of a "consume" POST (proposal or draft): the submission creates a row
 * and atomically transitions its parent, or hits a `409` when the parent is no
 * longer in the expected state (already consumed by a concurrent run, G2). The
 * conflict is surfaced rather than thrown so the routine skips and continues.
 */
export interface SubmitProposalResult {
  readonly status: number;
  /** `201` — the proposal was created and its source RawItem consumed. */
  readonly created: boolean;
  /** `409` — the source RawItem was no longer `queued`. */
  readonly conflict: boolean;
  /** The response envelope's `data` field (the created proposal on `201`). */
  readonly data: unknown;
}

/** Outcome of submitting an enriched draft (mirrors {@link SubmitProposalResult}). */
export interface SubmitDraftResult {
  readonly status: number;
  /** `201` — the draft was created and its parent Proposal consumed. */
  readonly created: boolean;
  /** `409` — the parent Proposal was no longer `approved`. */
  readonly conflict: boolean;
  /** The response envelope's `data` field (the created draft on `201`). */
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
  /** Fetches one raw item by id (spec 008 §5); `null` on 404. */
  getRawItem(id: string): Promise<RawItem | null>;
  /** Submits an ideation proposal to `POST /api/routines/proposals`. */
  submitProposal(payload: ProposalPayload): Promise<SubmitProposalResult>;
  /** Lists proposals from `GET /api/routines/proposals`, optionally by status. */
  listProposals(status?: ProposalStatus): Promise<Proposal[]>;
  /** Submits an enriched draft to `POST /api/routines/drafts`. */
  submitDraft(payload: DraftPayload): Promise<SubmitDraftResult>;
  /** Reports a run outcome to `POST /api/routines/runs` (health/alerting). */
  reportRun(routine: RoutineName, status: RoutineRunStatus): Promise<void>;
  /** Posts the day's created proposals to `POST /api/routines/digest` (spec 008 §3). */
  submitDigest(payload: DailyDigestPayload): Promise<void>;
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

  async function readEnvelope(response: Response): Promise<Envelope | null> {
    return (await response.json().catch(() => null)) as Envelope | null;
  }

  /** GET a list resource, optionally filtered by `?status=`. */
  async function listResource<T>(
    basePath: string,
    status: string | undefined,
  ): Promise<T[]> {
    const route = status
      ? `${basePath}?status=${encodeURIComponent(status)}`
      : basePath;
    const response = await get(route);
    const envelope = await readEnvelope(response);
    if (!response.ok) {
      throw new RoutinesApiError(response.status, route, envelope);
    }
    // The read endpoints always envelope a list as `{ data: [...] }`. A missing
    // or non-array `data` is a malformed response — fail loud rather than
    // silently yielding an empty list that callers would read as "nothing to do".
    if (!Array.isArray(envelope?.data)) {
      throw new RoutinesApiError(response.status, route, envelope);
    }
    return envelope.data as T[];
  }

  /**
   * POST a "consume" submission (proposal/draft): `201` creates and consumes the
   * parent, `409` is the expected compare-and-set conflict (G2) reported rather
   * than thrown, any other status is a hard error.
   */
  async function consumePost(
    route: string,
    payload: unknown,
  ): Promise<{
    status: number;
    created: boolean;
    conflict: boolean;
    data: unknown;
  }> {
    const response = await post(route, payload);
    const envelope = await readEnvelope(response);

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

    async getRawItem(id) {
      const route = `/api/routines/raw-items/${encodeURIComponent(id)}`;
      const response = await get(route);
      if (response.status === 404) {
        return null;
      }
      const envelope = await readEnvelope(response);
      if (!response.ok || envelope?.data == null) {
        throw new RoutinesApiError(response.status, route, envelope);
      }
      return envelope.data as RawItem;
    },

    listRawItems(status) {
      return listResource<RawItem>("/api/routines/raw-items", status);
    },

    // `async` so a synchronous Zod `parse` failure surfaces as a rejected
    // promise (validate-before-fetch), not a synchronous throw at the call site.
    async submitProposal(payload) {
      const parsed = createProposalSchema.parse(payload);
      return consumePost("/api/routines/proposals", parsed);
    },

    listProposals(status) {
      return listResource<Proposal>("/api/routines/proposals", status);
    },

    async submitDraft(payload) {
      const parsed = createDraftSchema.parse(payload);
      return consumePost("/api/routines/drafts", parsed);
    },

    async reportRun(routine, status) {
      const parsed = reportRoutineRunSchema.parse({ routine, status });
      const route = "/api/routines/runs";
      const response = await post(route, parsed);
      if (!response.ok) {
        const envelope = await readEnvelope(response);
        throw new RoutinesApiError(response.status, route, envelope);
      }
    },

    async submitDigest(payload) {
      const parsed = dailyDigestSchema.parse(payload);
      const route = "/api/routines/digest";
      const response = await post(route, parsed);
      if (!response.ok) {
        const envelope = await readEnvelope(response);
        throw new RoutinesApiError(response.status, route, envelope);
      }
    },
  };
}
