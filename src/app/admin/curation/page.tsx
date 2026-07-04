import Link from "next/link";
import { CurationStatusBadge } from "@/components/admin/CurationStatusBadge";
import { DraftPublishActions } from "@/components/admin/DraftPublishActions";
import { DraftReviewActions } from "@/components/admin/DraftReviewActions";
import { ProposalReviewActions } from "@/components/admin/ProposalReviewActions";
import { RawItemReviewActions } from "@/components/admin/RawItemReviewActions";
import { RetrySideEffectsAction } from "@/components/admin/RetrySideEffectsAction";
import {
  listDrafts,
  listProposals,
  listRawItems,
} from "@/modules/curation/api/curation.controller";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import { getRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import type {
  Draft,
  DraftStatus,
  Proposal,
  ProposalStatus,
} from "@/modules/curation/domain/curation.types";
import { isLinkedInConfigured } from "@/modules/curation/services/linkedin.service";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import type { Post } from "@/modules/posts/domain/post.types";

// Curation data is database-backed and mutable; render per request.
export const dynamic = "force-dynamic";

/** Max discardable RawItems rendered on the queue page (triage happens in bulk via ideation anyway). */
const RAW_ITEMS_DISPLAY_LIMIT = 10;

/** A published Post whose draft still has a side effect pending (Fase 5, B6/B7). */
interface PendingSideEffectPost {
  readonly post: Post;
  readonly missingCoverImage: boolean;
  readonly missingLinkedIn: boolean;
}

/**
 * Published drafts whose Post is still missing an expected side effect: a
 * cover image the draft's prompt should have produced, or a LinkedIn
 * cross-post when LinkedIn is configured. Keyed guards (`coverImageUrl`,
 * `linkedinCrossPostedAt`) make the retry action idempotent.
 */
function findPendingSideEffectPosts(
  drafts: readonly Draft[],
  posts: readonly Post[],
): PendingSideEffectPost[] {
  const linkedInConfigured = isLinkedInConfigured();
  const postsById = new Map(posts.map((post) => [post.id, post]));
  const pending: PendingSideEffectPost[] = [];
  for (const draft of drafts) {
    if (draft.status !== "published" || !draft.publishedPostId) {
      continue;
    }
    const post = postsById.get(draft.publishedPostId);
    if (!post) {
      continue;
    }
    const missingCoverImage = Boolean(
      draft.coverImagePrompt && !post.coverImageUrl,
    );
    const missingLinkedIn = linkedInConfigured && !post.linkedinCrossPostedAt;
    if (missingCoverImage || missingLinkedIn) {
      pending.push({ post, missingCoverImage, missingLinkedIn });
    }
  }
  return pending;
}

export default async function CurationQueuePage() {
  // One findAll per entity; the sections below are derived in memory.
  const [proposals, drafts, rawItems, posts] = await Promise.all([
    listProposals(getProposalRepository()),
    listDrafts(getDraftRepository()),
    listRawItems(getRawItemRepository()),
    getPostRepository().findAll(),
  ]);

  const pendingProposals = proposals.filter((p) => p.status === "pending");
  const revisionProposals = proposals.filter(
    (p) => p.status === "revision_requested",
  );
  const pendingDrafts = drafts.filter((d) => d.status === "pending");
  const editDrafts = drafts.filter((d) => d.status === "edit_requested");
  const approvedDrafts = drafts.filter((d) => d.status === "approved");
  // Discardable RawItems (spec §2.1): still `new` or `queued`, not yet
  // consumed by ideation. Ingest can create hundreds per run, so only the
  // first RAW_ITEMS_DISPLAY_LIMIT are rendered (with a "showing X of Y"
  // note) to keep the review sections above reachable.
  const discardableRawItems = rawItems.filter(
    (item) => item.status === "new" || item.status === "queued",
  );
  const visibleRawItems = discardableRawItems.slice(0, RAW_ITEMS_DISPLAY_LIMIT);
  const pendingSideEffectPosts = findPendingSideEffectPosts(drafts, posts);

  return (
    <section className="flex flex-col gap-10">
      <div>
        <h1
          className="font-display font-semibold text-[24px]"
          style={{ color: "var(--text)" }}
        >
          Curadoria
        </h1>
        <p className="text-[13px] mt-1" style={{ color: "var(--text-3)" }}>
          {pendingProposals.length} propostas · {pendingDrafts.length} rascunhos
          aguardando revisão
        </p>
      </div>

      <ProposalListSection
        title="Propostas pendentes"
        empty="Nenhuma proposta pendente."
        proposals={pendingProposals}
        renderActions={(proposal) => <ProposalReviewActions id={proposal.id} />}
      />

      {revisionProposals.length > 0 ? (
        <ProposalListSection
          title="Propostas aguardando revisão"
          empty=""
          proposals={revisionProposals}
          getNotes={(proposal) => proposal.revisionNotes}
        />
      ) : null}

      <DraftListSection
        title="Rascunhos pendentes"
        empty="Nenhum rascunho pendente."
        drafts={pendingDrafts}
        renderActions={(draft) => <DraftReviewActions id={draft.id} />}
      />

      {approvedDrafts.length > 0 ? (
        <DraftListSection
          title="Rascunhos aprovados (prontos para publicar)"
          empty=""
          drafts={approvedDrafts}
          renderActions={(draft) => <DraftPublishActions id={draft.id} />}
        />
      ) : null}

      {editDrafts.length > 0 ? (
        <DraftListSection
          title="Rascunhos aguardando edição"
          empty=""
          drafts={editDrafts}
          getNotes={(draft) => draft.editNotes}
        />
      ) : null}

      {pendingSideEffectPosts.length > 0 ? (
        <Section title="Publicados com efeitos pendentes" empty="">
          {pendingSideEffectPosts.map(
            ({ post, missingCoverImage, missingLinkedIn }) => (
              <li
                key={post.id}
                className="rounded-lg gradient-border p-5 flex flex-col gap-3"
                style={{ background: "var(--surface)" }}
              >
                <div>
                  <p
                    className="font-display font-medium text-[16px]"
                    style={{ color: "var(--text)" }}
                  >
                    {post.title}
                  </p>
                  <p
                    className="text-[13px] mt-1"
                    style={{ color: "var(--text-3)" }}
                  >
                    {[
                      missingCoverImage ? "imagem de capa pendente" : null,
                      missingLinkedIn
                        ? "cross-post do LinkedIn pendente"
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <RetrySideEffectsAction postId={post.id} />
              </li>
            ),
          )}
        </Section>
      ) : null}

      <Section
        title="Itens brutos"
        empty="Nenhum item bruto aguardando triagem."
      >
        {visibleRawItems.map((item) => (
          <li
            key={item.id}
            className="rounded-lg gradient-border p-5 flex flex-col gap-3"
            style={{ background: "var(--surface)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p
                  className="font-display font-medium text-[16px]"
                  style={{ color: "var(--text)" }}
                >
                  {item.title}
                </p>
                <p
                  className="text-[13px] mt-1 font-mono"
                  style={{ color: "var(--text-2)" }}
                >
                  {item.sourceUrl}
                </p>
              </div>
              <span
                className="px-2 py-0.5 rounded-md text-[10px] font-mono uppercase tracking-wider"
                style={{
                  color: "var(--text-2)",
                  border: "1px solid var(--border)",
                }}
              >
                {item.status}
              </span>
            </div>
            <RawItemReviewActions id={item.id} />
          </li>
        ))}
      </Section>
      {discardableRawItems.length > visibleRawItems.length ? (
        <p className="text-[13px] -mt-6" style={{ color: "var(--text-3)" }}>
          Exibindo {visibleRawItems.length} de {discardableRawItems.length}{" "}
          itens brutos — os demais entram na fila da ideação normalmente.
        </p>
      ) : null}
    </section>
  );
}

function Section({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: React.ReactNode;
}) {
  const items = Array.isArray(children) ? children : [children];
  const isEmpty = items.every((child) => !child);

  return (
    <div>
      <h2
        className="font-display font-semibold text-[18px] mb-4"
        style={{ color: "var(--text)" }}
      >
        {title}
      </h2>
      {isEmpty && empty ? (
        <p className="text-[13px]" style={{ color: "var(--text-3)" }}>
          {empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">{children}</ul>
      )}
    </div>
  );
}

/** Renders a `Proposal[]` as a `Section` of `Card`s (queue page's proposal queues share this shape). */
function ProposalListSection({
  title,
  empty,
  proposals,
  getNotes,
  renderActions,
}: {
  title: string;
  empty: string;
  proposals: readonly Proposal[];
  getNotes?: (proposal: Proposal) => string | null;
  renderActions?: (proposal: Proposal) => React.ReactNode;
}) {
  return (
    <Section title={title} empty={empty}>
      {proposals.map((proposal) => (
        <Card
          key={proposal.id}
          href={`/admin/curation/proposals/${proposal.id}`}
          title={proposal.title}
          subtitle={proposal.angle}
          status={proposal.status}
          notes={getNotes?.(proposal)}
        >
          {renderActions?.(proposal)}
        </Card>
      ))}
    </Section>
  );
}

/** Renders a `Draft[]` as a `Section` of `Card`s (queue page's draft queues share this shape). */
function DraftListSection({
  title,
  empty,
  drafts,
  getNotes,
  renderActions,
}: {
  title: string;
  empty: string;
  drafts: readonly Draft[];
  getNotes?: (draft: Draft) => string | null;
  renderActions?: (draft: Draft) => React.ReactNode;
}) {
  return (
    <Section title={title} empty={empty}>
      {drafts.map((draft) => (
        <Card
          key={draft.id}
          href={`/admin/curation/drafts/${draft.id}`}
          title={draft.title}
          subtitle={`/${draft.slug}`}
          status={draft.status}
          notes={getNotes?.(draft)}
        >
          {renderActions?.(draft)}
        </Card>
      ))}
    </Section>
  );
}

function Card({
  href,
  title,
  subtitle,
  status,
  notes,
  children,
}: {
  href: string;
  title: string;
  subtitle: string;
  status: ProposalStatus | DraftStatus;
  notes?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <li
      className="rounded-lg gradient-border p-5 flex flex-col gap-3"
      style={{ background: "var(--surface)" }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link
            href={href}
            className="font-display font-medium text-[16px] hover:underline"
            style={{ color: "var(--text)" }}
          >
            {title}
          </Link>
          <p
            className="text-[13px] mt-1 font-mono"
            style={{ color: "var(--text-2)" }}
          >
            {subtitle}
          </p>
        </div>
        <CurationStatusBadge status={status} />
      </div>
      {notes ? (
        <p
          className="text-[12.5px] rounded-md p-2"
          style={{ color: "var(--text-2)", background: "var(--bg-elev)" }}
        >
          {notes}
        </p>
      ) : null}
      {children}
    </li>
  );
}
