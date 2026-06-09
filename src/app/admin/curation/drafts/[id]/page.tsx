import Link from "next/link";
import { notFound } from "next/navigation";
import { CurationStatusBadge } from "@/components/admin/CurationStatusBadge";
import { DraftReviewActions } from "@/components/admin/DraftReviewActions";
import { getDraft } from "@/modules/curation/api/curation.controller";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";

export const dynamic = "force-dynamic";

export default async function DraftDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const draft = await getDraft(getDraftRepository(), id);
  if (!draft) {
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
            {draft.title}
          </h1>
          <p
            className="text-[12.5px] font-mono mt-1"
            style={{ color: "var(--text-3)" }}
          >
            /{draft.slug} · {draft.category} · {draft.tags.join(", ")}
          </p>
        </div>
        <CurationStatusBadge status={draft.status} />
      </header>

      <Field label="Resumo">{draft.excerpt}</Field>

      {draft.coverImagePrompt ? (
        <Field label="Prompt da capa">{draft.coverImagePrompt}</Field>
      ) : null}

      <div>
        <h2
          className="text-[12px] font-mono uppercase tracking-wider mb-2"
          style={{ color: "var(--text-3)" }}
        >
          Conteúdo (Markdown)
        </h2>
        <pre
          className="whitespace-pre-wrap text-[13px] leading-relaxed rounded-md p-4 overflow-x-auto"
          style={{
            color: "var(--text)",
            background: "var(--bg-elev)",
            fontFamily: "var(--font-mono)",
          }}
        >
          {draft.content}
        </pre>
      </div>

      {draft.editNotes ? (
        <Field label="Notas da edição">{draft.editNotes}</Field>
      ) : null}

      {draft.publishedPostId ? (
        <Field label="Post publicado">{draft.publishedPostId}</Field>
      ) : null}

      {draft.status === "pending" ? <DraftReviewActions id={draft.id} /> : null}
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
