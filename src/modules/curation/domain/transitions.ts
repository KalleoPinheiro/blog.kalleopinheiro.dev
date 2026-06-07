/**
 * Curation state-guard (spec §2.4) — the single source of truth for legal
 * status changes across RawItem, Proposal and Draft. The TRANSITIONS table
 * mirrors the §2.1–§2.3 diagrams; every status-changing write must compute its
 * target through {@link nextState}, never via a raw status setter, so illegal
 * jumps (e.g. `published → pending`) are impossible. Pure, no I/O.
 */
export const TRANSITIONS = {
  rawItem: {
    new: { queue: "queued", discard: "discarded" },
    queued: { ideate: "ideated", discard: "discarded" },
  },
  proposal: {
    pending: {
      approve: "approved",
      reject: "rejected",
      request_revision: "revision_requested",
    },
    revision_requested: { resubmit: "pending" },
    approved: { draft: "drafted" },
  },
  draft: {
    pending: { approve: "approved", request_edit: "edit_requested" },
    edit_requested: { resubmit: "pending" },
    approved: { publish: "published" },
  },
} as const;

// All types are DERIVED from TRANSITIONS so the table stays the single source of
// truth and invalid transitions are rejected at compile time.
type Transitions = typeof TRANSITIONS;
export type Entity = keyof Transitions;
export type StateOf<E extends Entity> = keyof Transitions[E];
export type AllowedEventsFor<
  E extends Entity,
  From extends StateOf<E>,
> = keyof Transitions[E][From];
export type NextStateFor<
  E extends Entity,
  From extends StateOf<E>,
  Ev extends AllowedEventsFor<E, From>,
> = Transitions[E][From][Ev];

/** Thrown when a `(from, event)` pair is not in the table. Maps to HTTP 409. */
export class IllegalTransitionError extends Error {
  constructor(entity: string, from: string, event: string) {
    super(`Illegal transition: ${entity} cannot '${event}' from '${from}'`);
    this.name = "IllegalTransitionError";
  }
}

/**
 * Returns the next state for a `(entity, from, event)` triple. An illegal pair
 * fails to type-check; at runtime (e.g. values coming from the database) it
 * throws {@link IllegalTransitionError}.
 */
export function nextState<
  E extends Entity,
  From extends StateOf<E>,
  Ev extends AllowedEventsFor<E, From>,
>(entity: E, from: From, event: Ev): NextStateFor<E, From, Ev> {
  const states = TRANSITIONS[entity] as Record<
    string,
    Record<string, string> | undefined
  >;
  const target = states[from as string]?.[event as string];
  if (target === undefined) {
    throw new IllegalTransitionError(entity, String(from), String(event));
  }
  return target as NextStateFor<E, From, Ev>;
}
