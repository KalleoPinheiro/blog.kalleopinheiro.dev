import type {
  DraftStatus,
  ProposalStatus,
} from "@/modules/curation/domain/curation.types";

type CurationStatus = ProposalStatus | DraftStatus;

/** Portuguese labels for every Proposal/Draft status (exhaustive). */
const STATUS_LABELS: Record<CurationStatus, string> = {
  pending: "pendente",
  approved: "aprovado",
  rejected: "rejeitado",
  revision_requested: "revisão pedida",
  drafted: "rascunhado",
  edit_requested: "edição pedida",
  published: "publicado",
};

const STATUS_COLORS: Record<CurationStatus, string> = {
  pending: "var(--accent-amber)",
  approved: "var(--accent-mint)",
  rejected: "var(--accent-amber)",
  revision_requested: "var(--accent-violet)",
  drafted: "var(--accent-cyan)",
  edit_requested: "var(--accent-violet)",
  published: "var(--accent-mint)",
};

/** Small status pill shared across the curation queue and detail views. */
export function CurationStatusBadge({ status }: { status: CurationStatus }) {
  return (
    <span
      className="px-2 py-0.5 rounded-md text-[10px] font-mono uppercase tracking-wider"
      style={{
        color: STATUS_COLORS[status],
        border: "1px solid var(--border)",
      }}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
