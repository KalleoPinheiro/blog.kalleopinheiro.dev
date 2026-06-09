import Link from "next/link";
import { notFound } from "next/navigation";
import { CurationStatusBadge } from "@/components/admin/CurationStatusBadge";
import { ProposalReviewActions } from "@/components/admin/ProposalReviewActions";
import { getProposal } from "@/modules/curation/api/curation.controller";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";

export const dynamic = "force-dynamic";

export default async function ProposalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const proposal = await getProposal(getProposalRepository(), id);
  if (!proposal) {
    notFound();
  }

  return (
    <section className="flex flex-col gap-6 max-w-[760px]">
      <Link
        href="/admin/curation"
        className="text-[12.5px] font-mono"
        style={{ color: "var(--text-2)" }}
      >
        ← voltar para a fila
      </Link>

      <header className="flex items-start justify-between gap-3">
        <div>
          <h1
            className="font-display font-semibold text-[24px]"
            style={{ color: "var(--text)" }}
          >
            {proposal.title}
          </h1>
          <p className="text-[14px] mt-1" style={{ color: "var(--text-2)" }}>
            {proposal.angle}
          </p>
        </div>
        <CurationStatusBadge status={proposal.status} />
      </header>

      <Field label="Público-alvo">{proposal.targetAudience}</Field>

      <div>
        <h2
          className="text-[12px] font-mono uppercase tracking-wider mb-2"
          style={{ color: "var(--text-3)" }}
        >
          Outline
        </h2>
        <ol
          className="list-decimal pl-5 flex flex-col gap-1 text-[14px]"
          style={{ color: "var(--text)" }}
        >
          {proposal.outline.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </div>

      {proposal.revisionNotes ? (
        <Field label="Notas da revisão">{proposal.revisionNotes}</Field>
      ) : null}

      {proposal.status === "pending" ? (
        <ProposalReviewActions id={proposal.id} />
      ) : null}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2
        className="text-[12px] font-mono uppercase tracking-wider mb-1"
        style={{ color: "var(--text-3)" }}
      >
        {label}
      </h2>
      <p className="text-[14px]" style={{ color: "var(--text)" }}>
        {children}
      </p>
    </div>
  );
}
