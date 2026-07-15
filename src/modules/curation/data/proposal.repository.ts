import { and, eq, inArray } from "drizzle-orm";
import type {
  CreateProposalInput,
  Proposal,
  ProposalStatus,
} from "@/modules/curation/domain/curation.types";
import { nextState } from "@/modules/curation/domain/transitions";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import {
  type ProposalRow,
  proposals,
} from "@/modules/shared/database/schema/proposals";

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
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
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

/** Returns the Proposal repository (Postgres, the only adapter — spec §7). */
export function getProposalRepository(): ProposalRepository {
  return new PostgresProposalRepository(getDb());
}
