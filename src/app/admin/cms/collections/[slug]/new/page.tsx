import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentForm } from "@/components/admin/cms/DocumentForm";
import { toCollectionFormSchema } from "@/modules/cms/api/form-schema";
import { getCmsInstance } from "@/modules/cms/instance";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export default async function NewDocumentPage({ params }: PageProps) {
  const { slug } = await params;
  const { cms } = getCmsInstance();
  const collection = cms.collection(slug);
  if (!collection || collection.admin?.hidden === true) {
    notFound();
  }
  const schema = toCollectionFormSchema(collection, cms.config.localization);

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
      <h1
        className="font-display font-semibold text-[24px] mb-6"
        style={{ color: "var(--text)" }}
      >
        Novo · {schema.labelSingular}
      </h1>
      <DocumentForm schema={schema} />
    </section>
  );
}
