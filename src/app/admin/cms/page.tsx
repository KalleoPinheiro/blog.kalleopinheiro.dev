import Link from "next/link";
import { getCmsInstance } from "@/modules/cms/instance";

export const dynamic = "force-dynamic";

/** CMS dashboard: every collection and global declared in cms.config.ts. */
export default async function CmsDashboard() {
  const { cms } = getCmsInstance();
  const collections = await Promise.all(
    cms.config.collections
      .filter((collection) => collection.admin?.hidden !== true)
      .map(async (collection) => {
        const count = await cms.count({
          collection: collection.slug,
          overrideAccess: true,
        });
        return {
          slug: collection.slug,
          label: collection.labels?.plural ?? collection.slug,
          total: count.ok ? count.data.totalDocs : 0,
          isAuth: Boolean(collection.auth),
          isUpload: Boolean(collection.upload),
          hasDrafts:
            typeof collection.versions === "object"
              ? (collection.versions.drafts ?? false)
              : false,
        };
      }),
  );
  const globals = cms.config.globals ?? [];

  return (
    <section>
      <h1
        className="font-display font-semibold text-[24px] mb-1"
        style={{ color: "var(--text)" }}
      >
        CMS
      </h1>
      <p className="text-[13px] mb-6" style={{ color: "var(--text-3)" }}>
        Headless CMS config-driven — collections, globals, versões e uploads.
      </p>

      <h2
        className="font-mono text-[11px] uppercase tracking-wider mb-3"
        style={{ color: "var(--text-3)" }}
      >
        Collections
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        {collections.map((collection) => (
          <Link
            key={collection.slug}
            href={`/admin/cms/collections/${collection.slug}`}
            className="rounded-lg gradient-border card-hover p-4 block"
            style={{ background: "var(--surface)" }}
          >
            <div className="flex items-center justify-between">
              <span
                className="font-medium text-[15px]"
                style={{ color: "var(--text)" }}
              >
                {collection.label}
              </span>
              <span
                className="font-mono text-[12px]"
                style={{ color: "var(--text-3)" }}
              >
                {collection.total} docs
              </span>
            </div>
            <p
              className="text-[12px] mt-1 font-mono"
              style={{ color: "var(--text-3)" }}
            >
              {[
                collection.isAuth ? "auth" : null,
                collection.isUpload ? "upload" : null,
                collection.hasDrafts ? "drafts" : null,
              ]
                .filter(Boolean)
                .join(" · ") || "collection"}
            </p>
          </Link>
        ))}
      </div>

      <h2
        className="font-mono text-[11px] uppercase tracking-wider mb-3"
        style={{ color: "var(--text-3)" }}
      >
        Globals
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {globals.map((globalConfig) => (
          <Link
            key={globalConfig.slug}
            href={`/admin/cms/globals/${globalConfig.slug}`}
            className="rounded-lg gradient-border card-hover p-4 block"
            style={{ background: "var(--surface)" }}
          >
            <span
              className="font-medium text-[15px]"
              style={{ color: "var(--text)" }}
            >
              {globalConfig.label ?? globalConfig.slug}
            </span>
            <p
              className="text-[12px] mt-1 font-mono"
              style={{ color: "var(--text-3)" }}
            >
              global
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
