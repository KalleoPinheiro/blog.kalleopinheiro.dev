import Link from "next/link";
import { notFound } from "next/navigation";
import { toCollectionFormSchema } from "@/modules/cms/api/form-schema";
import { getCmsInstance } from "@/modules/cms/instance";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
};

function cellValue(value: unknown): string {
  if (value === undefined || value === null) {
    return "—";
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  const text = String(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}

/** List view of a collection: columns from the config, drafts included. */
export default async function CollectionListPage({
  params,
  searchParams,
}: PageProps) {
  const { slug } = await params;
  const { page: pageParam } = await searchParams;
  const { cms } = getCmsInstance();
  const collection = cms.collection(slug);
  if (!collection || collection.admin?.hidden === true) {
    notFound();
  }
  const schema = toCollectionFormSchema(collection, cms.config.localization);
  const page = Number(pageParam) > 0 ? Number(pageParam) : 1;
  const result = await cms.find({
    collection: slug,
    overrideAccess: true,
    draft: schema.hasDrafts,
    depth: 0,
    limit: 20,
    page,
  });
  if (!result.ok) {
    notFound();
  }
  const { docs, totalDocs, totalPages, hasPrevPage, hasNextPage } = result.data;
  const columns = schema.defaultColumns;

  return (
    <section>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1
            className="font-display font-semibold text-[24px]"
            style={{ color: "var(--text)" }}
          >
            {schema.labelPlural}
          </h1>
          <p className="text-[13px] mt-1" style={{ color: "var(--text-3)" }}>
            {totalDocs} no total ·{" "}
            <Link href="/admin/cms" style={{ color: "var(--text-2)" }}>
              ← CMS
            </Link>
          </p>
        </div>
        <Link
          href={`/admin/cms/collections/${slug}/new`}
          className="px-4 h-9 inline-flex items-center rounded-md text-[13px] font-medium gradient-border card-hover"
          style={{ background: "var(--surface)", color: "var(--text)" }}
        >
          + Novo
        </Link>
      </div>

      <div
        className="rounded-lg gradient-border overflow-hidden"
        style={{ background: "var(--surface)" }}
      >
        <table className="w-full text-left text-[13.5px]">
          <thead>
            <tr
              style={{ color: "var(--text-3)" }}
              className="font-mono text-[11px] uppercase tracking-wider"
            >
              {columns.map((column) => (
                <th key={column} className="px-4 py-3 font-normal">
                  {column}
                </th>
              ))}
              <th className="px-4 py-3 font-normal text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((doc) => (
              <tr
                key={String(doc.id)}
                className="border-t"
                style={{ borderColor: "var(--border)" }}
              >
                {columns.map((column) => (
                  <td
                    key={column}
                    className="px-4 py-3"
                    style={{ color: "var(--text)" }}
                  >
                    {cellValue(doc[column])}
                  </td>
                ))}
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/admin/cms/collections/${slug}/${String(doc.id)}`}
                    className="text-[12.5px] font-mono"
                    style={{ color: "var(--text-2)" }}
                  >
                    editar
                  </Link>
                </td>
              </tr>
            ))}
            {docs.length === 0 ? (
              <tr className="border-t" style={{ borderColor: "var(--border)" }}>
                <td
                  colSpan={columns.length + 1}
                  className="px-4 py-6 text-center text-[13px]"
                  style={{ color: "var(--text-3)" }}
                >
                  Nenhum documento ainda.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center gap-3 mt-4 text-[13px] font-mono">
          {hasPrevPage ? (
            <Link
              href={`/admin/cms/collections/${slug}?page=${page - 1}`}
              style={{ color: "var(--text-2)" }}
            >
              ← anterior
            </Link>
          ) : null}
          <span style={{ color: "var(--text-3)" }}>
            página {page} de {totalPages}
          </span>
          {hasNextPage ? (
            <Link
              href={`/admin/cms/collections/${slug}?page=${page + 1}`}
              style={{ color: "var(--text-2)" }}
            >
              próxima →
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
