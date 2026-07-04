import { and, eq, inArray } from "drizzle-orm";
import type {
  CreateDraftInput,
  Draft,
  DraftStatus,
} from "@/modules/curation/domain/curation.types";
import { nextState } from "@/modules/curation/domain/transitions";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import { logMissingTimestamp } from "@/modules/shared/database/timestamp-fallback";
import { type DraftRow, drafts } from "@/modules/shared/database/schema/drafts";

/**
 * Persistence contract for Drafts. Status changes are intent-named transition
 * methods (never a generic status setter): each is an atomic compare-and-set on
 * the current state (spec §2.4) and resolves to the updated entity, or
 * `undefined` when the draft is not in the expected state — surfaced as HTTP
 * 409. The full publish transaction (slug uniqueness + createPost, §2.5) is the
 * publish controller's job (Phase 6); `publish` here is its CAS building block.
 */
export interface DraftRepository {
  create(input: CreateDraftInput): Promise<Draft>;
  findById(id: string): Promise<Draft | undefined>;
  findAll(): Promise<Draft[]>;
  findByStatus(status: DraftStatus): Promise<Draft[]>;
  /** Finds the Draft that produced a given Post (Fase 5 retry lookup). */
  findByPublishedPostId(postId: string): Promise<Draft | undefined>;
  approve(id: string): Promise<Draft | undefined>;
  requestEdit(id: string, notes: string): Promise<Draft | undefined>;
  resubmit(id: string): Promise<Draft | undefined>;
  publish(id: string, publishedPostId: string): Promise<Draft | undefined>;
}

/** Extra fields a transition may set alongside `status`/`updatedAt` (ISO dates). */
interface DraftPatch {
  editNotes?: string | null;
  approvedAt?: string | null;
  publishedPostId?: string | null;
}

/** In-memory adapter (explicit test mode only). */
export class InMemoryDraftRepository implements DraftRepository {
  constructor(private readonly store: Map<string, Draft>) {}

  async create(input: CreateDraftInput): Promise<Draft> {
    const now = new Date().toISOString();
    const draft: Draft = {
      ...input,
      id: crypto.randomUUID(),
      status: "pending",
      editNotes: null,
      approvedAt: null,
      publishedPostId: null,
      coverImageUrl: null,
      createdAt: now,
      updatedAt: now,
    };
    this.store.set(draft.id, draft);
    return draft;
  }

  async findById(id: string): Promise<Draft | undefined> {
    return this.store.get(id);
  }

  async findAll(): Promise<Draft[]> {
    return Array.from(this.store.values());
  }

  async findByStatus(status: DraftStatus): Promise<Draft[]> {
    return Array.from(this.store.values()).filter(
      (draft) => draft.status === status,
    );
  }

  async findByPublishedPostId(postId: string): Promise<Draft | undefined> {
    return Array.from(this.store.values()).find(
      (draft) => draft.publishedPostId === postId,
    );
  }

  async approve(id: string): Promise<Draft | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("draft", "pending", "approve"),
      {
        approvedAt: new Date().toISOString(),
      },
    );
  }

  async requestEdit(id: string, notes: string): Promise<Draft | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("draft", "pending", "request_edit"),
      { editNotes: notes },
    );
  }

  async resubmit(id: string): Promise<Draft | undefined> {
    // G16: a resubmit re-enters the queue fresh — clear the prior edit notes.
    return this.casFrom(
      id,
      ["edit_requested"],
      nextState("draft", "edit_requested", "resubmit"),
      { editNotes: null },
    );
  }

  async publish(
    id: string,
    publishedPostId: string,
  ): Promise<Draft | undefined> {
    return this.casFrom(
      id,
      ["approved"],
      nextState("draft", "approved", "publish"),
      { publishedPostId },
    );
  }

  private casFrom(
    id: string,
    from: readonly DraftStatus[],
    to: DraftStatus,
    patch: DraftPatch = {},
  ): Draft | undefined {
    const draft = this.store.get(id);
    if (!draft || !from.includes(draft.status)) {
      return undefined;
    }
    const updated: Draft = {
      ...draft,
      ...patch,
      status: to,
      updatedAt: new Date().toISOString(),
    };
    this.store.set(id, updated);
    return updated;
  }
}

/** Maps a persisted row to the domain entity (timestamps → ISO, null-safe). */
export function toDraftEntity(row: DraftRow): Draft {
  return {
    id: row.id,
    proposalId: row.proposalId,
    title: row.title,
    slug: row.slug,
    content: row.content,
    excerpt: row.excerpt,
    tags: row.tags,
    category: row.category,
    coverImagePrompt: row.coverImagePrompt,
    coverImageUrl: row.coverImageUrl,
    status: row.status,
    editNotes: row.editNotes,
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
    publishedPostId: row.publishedPostId,
    createdAt:
      row.createdAt?.toISOString() ??
      logMissingTimestamp("Draft", row.id, "createdAt"),
    updatedAt:
      row.updatedAt?.toISOString() ??
      logMissingTimestamp("Draft", row.id, "updatedAt"),
  };
}

/** Columns a Postgres transition may set alongside `status`/`updatedAt`. */
interface DraftColumns {
  editNotes?: string | null;
  approvedAt?: Date | null;
  publishedPostId?: string | null;
}

/** Postgres adapter backed by Drizzle. */
export class PostgresDraftRepository implements DraftRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  async create(input: CreateDraftInput): Promise<Draft> {
    const rows = await this.db
      .insert(drafts)
      .values({
        proposalId: input.proposalId,
        title: input.title,
        slug: input.slug,
        content: input.content,
        excerpt: input.excerpt,
        tags: input.tags,
        category: input.category,
        coverImagePrompt: input.coverImagePrompt,
      })
      .returning();
    return toDraftEntity(rows[0]);
  }

  async findById(id: string): Promise<Draft | undefined> {
    const rows = await this.db.select().from(drafts).where(eq(drafts.id, id));
    return rows[0] ? toDraftEntity(rows[0]) : undefined;
  }

  async findAll(): Promise<Draft[]> {
    const rows = await this.db.select().from(drafts);
    return rows.map(toDraftEntity);
  }

  async findByStatus(status: DraftStatus): Promise<Draft[]> {
    const rows = await this.db
      .select()
      .from(drafts)
      .where(eq(drafts.status, status));
    return rows.map(toDraftEntity);
  }

  async findByPublishedPostId(postId: string): Promise<Draft | undefined> {
    const rows = await this.db
      .select()
      .from(drafts)
      .where(eq(drafts.publishedPostId, postId));
    return rows[0] ? toDraftEntity(rows[0]) : undefined;
  }

  async approve(id: string): Promise<Draft | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("draft", "pending", "approve"),
      {
        approvedAt: new Date(),
      },
    );
  }

  async requestEdit(id: string, notes: string): Promise<Draft | undefined> {
    return this.casFrom(
      id,
      ["pending"],
      nextState("draft", "pending", "request_edit"),
      { editNotes: notes },
    );
  }

  async resubmit(id: string): Promise<Draft | undefined> {
    // G16: clear the prior edit notes so the draft re-enters the queue fresh.
    return this.casFrom(
      id,
      ["edit_requested"],
      nextState("draft", "edit_requested", "resubmit"),
      { editNotes: null },
    );
  }

  async publish(
    id: string,
    publishedPostId: string,
  ): Promise<Draft | undefined> {
    return this.casFrom(
      id,
      ["approved"],
      nextState("draft", "approved", "publish"),
      { publishedPostId },
    );
  }

  /** Atomic compare-and-set on `status` (optimistic concurrency, spec §2.4). */
  private async casFrom(
    id: string,
    from: readonly DraftStatus[],
    to: DraftStatus,
    patch: DraftColumns = {},
  ): Promise<Draft | undefined> {
    const rows = await this.db
      .update(drafts)
      .set({ ...patch, status: to, updatedAt: new Date() })
      .where(and(eq(drafts.id, id), inArray(drafts.status, [...from])))
      .returning();
    return rows[0] ? toDraftEntity(rows[0]) : undefined;
  }
}

/**
 * Returns the Draft repository for the active persistence mode (no silent
 * fallback): Postgres when configured, in-memory only in explicit test mode.
 */
export function getDraftRepository(): DraftRepository {
  if (resolveDbMode() === "postgres") {
    return new PostgresDraftRepository(getDb());
  }
  return new InMemoryDraftRepository(getDatabase().drafts);
}
