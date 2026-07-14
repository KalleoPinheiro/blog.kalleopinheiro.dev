import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteDocumentButton } from "@/components/admin/cms/DeleteDocumentButton";
import { DocumentForm } from "@/components/admin/cms/DocumentForm";
import { toCollectionFormSchema } from "@/modules/cms/api/form-schema";
import { getCmsInstance } from "@/modules/cms/instance";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string; id: string }> };

export default async function EditDocumentPage({ params }: PageProps) {
  const { slug, id } = await params;
  const { cms } = getCmsInstance();
  const collection = cms.collection(slug);
  if (!collection || collection.admin?.hidden === true) {
    notFound();
  }
  const schema = toCollectionFormSchema(collection, cms.config.localization);
  const result = await cms.findById({
    collection: slug,
    id,
    overrideAccess: true,
    depth: 0,
    draft: schema.hasDrafts,
    locale: schema.defaultLocale,
  });
  if (!result.ok) {
    notFound();
  }
  const doc = result.data;
  const title = String(doc[schema.useAsTitle] ?? doc.id);

  return (
    <section>
      <p className="text-[13px] mb-4" style={{ color: "var(--text-3)" }}>
        <Link
          href={`/admin/cms/collections/${slug}`}
          style={{ color: "var(--text-2)" }}
        >
          ← {schema.labelPlural}
        </Link>
      </p>
      <div className="flex items-center justify-between mb-6">
        <h1
          className="font-display font-semibold text-[24px]"
          style={{ color: "var(--text)" }}
        >
          {title}
          {schema.hasDrafts && doc._status === "draft" ? (
            <span
              className="ml-3 px-2 py-1 rounded text-[11px] font-mono align-middle"
              style={{ background: "var(--surface)", color: "var(--text-3)" }}
            >
              rascunho
            </span>
          ) : null}
        </h1>
        <DeleteDocumentButton collection={slug} documentId={id} />
      </div>
      <DocumentForm schema={schema} documentId={id} initialData={doc} />
    </section>
  );
}
