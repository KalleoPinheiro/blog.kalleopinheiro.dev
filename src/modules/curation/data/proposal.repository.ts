import { and, eq, inArray } from "drizzle-orm";
import type {
  CreateProposalInput,
  Proposal,
  ProposalStatus,
} from "@/modules/curation/domain/curation.types";
import { nextState } from "@/modules/curation/domain/transitions";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import {
  type ProposalRow,
  proposals,
} from "@/modules/shared/database/schema/proposals";
import { logMissingTimestamp } from "@/modules/shared/database/timestamp-fallback";

/**
 * Persistence contract for Proposals. Status changes are intent-named
 * transition methods (never a generic status setter): each is an atomic
 * compare-and-set on the current state (spec §2.4) and resolves to the updated
 * entity, or `undefined` when the proposal is not in the expected state
 * (already moved / not found) — surfaced as HTTP 409.
 */
export interface ProposalRepository {
  create(input: CreateProposalInput): Promise<Proposal>;
  findById(id: string): Promise<Proposal | undefined>;
  findAll(): Promise<Proposal[]>;
  findByStatus(status: ProposalStatus): Promise<Proposal[]>;
  approve(id: string): Promise<Proposal | undefined>;
  reject(id: string): Promise<Proposal | undefined>;
  requestRevision(id: string, notes: string): Promise<Proposal | undefined>;
  resubmit(id: string): Promise<Proposal | undefined>;
  markDrafted(id: string): Promise<Proposal | undefined>;
}

/** Extra columns a transition may set alongside `status`/`updatedAt`. */
interface ReviewPatch {
  revisionNotes?: string | null;
  reviewedAt?: string | null;
}

/** In-memory adapter (explicit test mode only). */
export class InMemoryProposalRepository implements ProposalRepository {
  constructor(private readonly store: Map<string, Proposal>) {}

  async create(input: CreateProposalInput): Promise<Proposal> {
    const now = new Date().toISOString();
    const proposal: Proposal = {
      ...input,
      id: crypto.randomUUID(),
      status: "pending",
      revisionNotes: null,
      reviewedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.store.set(proposal.id, proposal);
    return proposal;
  }

  async findById(id: string): Promise<Proposal | undefined> {
    return this.store.get(id);
  }

  async findAll(): Promise<Proposal[]> {
    return Array.from(this.store.values());
  }

  async findByStatus(status: ProposalStatus): Promise<Proposal[]> {
    return Array.from(this.store.values()).filter(
      (proposal) => proposal.status === status,
    );
  }

  async approve(id: string): Promise<Proposal | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("proposal", "pending", "approve"),
      {
        reviewedAt: new Date().toISOString(),
      },
    );
  }

  async reject(id: string): Promise<Proposal | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("proposal", "pending", "reject"),
      {
        reviewedAt: new Date().toISOString(),
      },
    );
  }

  async requestRevision(
    id: string,
    notes: string,
  ): Promise<Proposal | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("proposal", "pending", "request_revision"),
      { revisionNotes: notes, reviewedAt: new Date().toISOString() },
    );
  }

  async resubmit(id: string): Promise<Proposal | undefined> {
    // G16: a resubmit re-enters the queue fresh — clear the prior review.
    return this.casFrom(
      id,
      ["revision_requested"],
      nextState("proposal", "revision_requested", "resubmit"),
      { revisionNotes: null, reviewedAt: null },
    );
  }

  async markDrafted(id: string): Promise<Proposal | undefined> {
    return this.casFrom(
      id,
      ["approved"],
      nextState("proposal", "approved", "draft"),
    );
  }

  private casFrom(
    id: string,
    from: readonly ProposalStatus[],
    to: ProposalStatus,
    patch: ReviewPatch = {},
  ): Proposal | undefined {
    const proposal = this.store.get(id);
    if (!proposal || !from.includes(proposal.status)) {
      return undefined;
    }
    const updated: Proposal = {
      ...proposal,
      ...patch,
      status: to,
      updatedAt: new Date().toISOString(),
    };
    this.store.set(id, updated);
    return updated;
  }
}

/** Maps a persisted row to the domain entity (timestamps → ISO, null-safe). */
export function toProposalEntity(row: ProposalRow): Proposal {
  return {
    id: row.id,
    rawItemId: row.rawItemId,
    title: row.title,
    angle: row.angle,
    targetAudience: row.targetAudience,
    outline: row.outline,
    status: row.status,
    revisionNotes: row.revisionNotes,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt:
      row.createdAt?.toISOString() ??
      logMissingTimestamp("Proposal", row.id, "createdAt"),
    updatedAt:
      row.updatedAt?.toISOString() ??
      logMissingTimestamp("Proposal", row.id, "updatedAt"),
  };
}

/** Columns a Postgres transition may set alongside `status`/`updatedAt`. */
interface ReviewColumns {
  revisionNotes?: string | null;
  reviewedAt?: Date | null;
}

/** Postgres adapter backed by Drizzle. */
export class PostgresProposalRepository implements ProposalRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  async create(input: CreateProposalInput): Promise<Proposal> {
    const rows = await this.db
      .insert(proposals)
      .values({
        rawItemId: input.rawItemId,
        title: input.title,
        angle: input.angle,
        targetAudience: input.targetAudience,
        outline: input.outline,
      })
      .returning();
    return toProposalEntity(rows[0]);
  }

  async findById(id: string): Promise<Proposal | undefined> {
    const rows = await this.db
      .select()
      .from(proposals)
      .where(eq(proposals.id, id));
    return rows[0] ? toProposalEntity(rows[0]) : undefined;
  }

  async findAll(): Promise<Proposal[]> {
    const rows = await this.db.select().from(proposals);
    return rows.map(toProposalEntity);
  }

  async findByStatus(status: ProposalStatus): Promise<Proposal[]> {
    const rows = await this.db
      .select()
      .from(proposals)
      .where(eq(proposals.status, status));
    return rows.map(toProposalEntity);
  }

  async approve(id: string): Promise<Proposal | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("proposal", "pending", "approve"),
      {
        reviewedAt: new Date(),
      },
    );
  }

  async reject(id: string): Promise<Proposal | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("proposal", "pending", "reject"),
      {
        reviewedAt: new Date(),
      },
    );
  }

  async requestRevision(
    id: string,
    notes: string,
  ): Promise<Proposal | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("proposal", "pending", "request_revision"),
      { revisionNotes: notes, reviewedAt: new Date() },
    );
  }

  async resubmit(id: string): Promise<Proposal | undefined> {
    // G16: clear the prior review so the proposal re-enters the queue fresh.
    return this.casFrom(
      id,
      ["revision_requested"],
      nextState("proposal", "revision_requested", "resubmit"),
      { revisionNotes: null, reviewedAt: null },
    );
  }

  async markDrafted(id: string): Promise<Proposal | undefined> {
    return this.casFrom(
      id,
      ["approved"],
      nextState("proposal", "approved", "draft"),
    );
  }

  /** Atomic compare-and-set on `status` (optimistic concurrency, spec §2.4). */
  private async casFrom(
    id: string,
    from: readonly ProposalStatus[],
    to: ProposalStatus,
    patch: ReviewColumns = {},
  ): Promise<Proposal | undefined> {
    const rows = await this.db
      .update(proposals)
      .set({ ...patch, status: to, updatedAt: new Date() })
      .where(and(eq(proposals.id, id), inArray(proposals.status, [...from])))
      .returning();
    return rows[0] ? toProposalEntity(rows[0]) : undefined;
  }
}

/**
 * Returns the Proposal repository for the active persistence mode (no silent
 * fallback): Postgres when configured, in-memory only in explicit test mode.
 */
export function getProposalRepository(): ProposalRepository {
  if (resolveDbMode() === "postgres") {
    return new PostgresProposalRepository(getDb());
  }
  return new InMemoryProposalRepository(getDatabase().proposals);
}
