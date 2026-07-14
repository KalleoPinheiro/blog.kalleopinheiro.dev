import Link from "next/link";
import { notFound } from "next/navigation";
import { GlobalForm } from "@/components/admin/cms/GlobalForm";
import { toGlobalFormSchema } from "@/modules/cms/api/form-schema";
import { getCmsInstance } from "@/modules/cms/instance";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export default async function GlobalEditPage({ params }: PageProps) {
  const { slug } = await params;
  const { cms } = getCmsInstance();
  const globalConfig = cms.global(slug);
  if (!globalConfig) {
    notFound();
  }
  const schema = toGlobalFormSchema(globalConfig, cms.config.localization);
  const result = await cms.findGlobal({
    slug,
    overrideAccess: true,
    depth: 0,
    locale: schema.defaultLocale,
  });
  const initialData = result.ok ? result.data : {};

  return (
    <section>
      <p className="text-[13px] mb-4" style={{ color: "var(--text-3)" }}>
        <Link href="/admin/cms" style={{ color: "var(--text-2)" }}>
          ← CMS
        </Link>
      </p>
      <h1
        className="font-display font-semibold text-[24px] mb-6"
        style={{ color: "var(--text)" }}
      >
        {schema.label}
      </h1>
      <GlobalForm schema={schema} initialData={initialData} />
    </section>
  );
}
