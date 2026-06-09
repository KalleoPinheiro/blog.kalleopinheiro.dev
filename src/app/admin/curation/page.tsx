import { DraftReviewActions } from "@/components/admin/DraftReviewActions";
import { ProposalReviewActions } from "@/components/admin/ProposalReviewActions";
import {
  listDrafts,
  listProposals,
} from "@/modules/curation/api/curation.controller";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";

// Curation data is database-backed and mutable; render per request.
export const dynamic = "force-dynamic";

export default async function CurationQueuePage() {
  const [proposals, drafts] = await Promise.all([
    listProposals(getProposalRepository(), "pending"),
    listDrafts(getDraftRepository(), "pending"),
  ]);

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
          {proposals.length} propostas · {drafts.length} rascunhos aguardando
          revisão
        </p>
      </div>

      <div>
        <h2
          className="font-display font-semibold text-[18px] mb-4"
          style={{ color: "var(--text)" }}
        >
          Propostas pendentes
        </h2>
        {proposals.length === 0 ? (
          <p className="text-[13px]" style={{ color: "var(--text-3)" }}>
            Nenhuma proposta pendente.
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {proposals.map((proposal) => (
              <li
                key={proposal.id}
                className="rounded-lg gradient-border p-5 flex flex-col gap-3"
                style={{ background: "var(--surface)" }}
              >
                <div>
                  <h3
                    className="font-display font-medium text-[16px]"
                    style={{ color: "var(--text)" }}
                  >
                    {proposal.title}
                  </h3>
                  <p
                    className="text-[13px] mt-1"
                    style={{ color: "var(--text-2)" }}
                  >
                    {proposal.angle}
                  </p>
                </div>
                <ProposalReviewActions id={proposal.id} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h2
          className="font-display font-semibold text-[18px] mb-4"
          style={{ color: "var(--text)" }}
        >
          Rascunhos pendentes
        </h2>
        {drafts.length === 0 ? (
          <p className="text-[13px]" style={{ color: "var(--text-3)" }}>
            Nenhum rascunho pendente.
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {drafts.map((draft) => (
              <li
                key={draft.id}
                className="rounded-lg gradient-border p-5 flex flex-col gap-3"
                style={{ background: "var(--surface)" }}
              >
                <div>
                  <h3
                    className="font-display font-medium text-[16px]"
                    style={{ color: "var(--text)" }}
                  >
                    {draft.title}
                  </h3>
                  <p
                    className="text-[12.5px] font-mono mt-1"
                    style={{ color: "var(--text-3)" }}
                  >
                    /{draft.slug}
                  </p>
                </div>
                <DraftReviewActions id={draft.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
