import Link from "next/link";
import { DeletePostButton } from "@/components/admin/DeletePostButton";
import { CATEGORIES } from "@/lib/posts";
import { listPosts } from "@/modules/posts/api/post.controller";
import { getPostRepository } from "@/modules/posts/data/post.repository";

export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  const posts = await listPosts(getPostRepository(), {});
  const featuredCount = posts.filter((post) => post.featured).length;

  return (
    <section>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1
            className="font-display font-semibold text-[24px]"
            style={{ color: "var(--text)" }}
          >
            Posts
          </h1>
          <p className="text-[13px] mt-1" style={{ color: "var(--text-3)" }}>
            {posts.length} no total · {featuredCount} em destaque
          </p>
        </div>
        <Link
          href="/admin/posts/new"
          className="px-4 h-9 inline-flex items-center rounded-md text-[13px] font-medium gradient-border card-hover"
          style={{ background: "var(--surface)", color: "var(--text)" }}
        >
          + Novo post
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
              <th className="px-4 py-3 font-normal">Título</th>
              <th className="px-4 py-3 font-normal">Categoria</th>
              <th className="px-4 py-3 font-normal">Data</th>
              <th className="px-4 py-3 font-normal text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((post) => (
              <tr
                key={post.id}
                className="border-t"
                style={{ borderColor: "var(--border)" }}
              >
                <td className="px-4 py-3" style={{ color: "var(--text)" }}>
                  {post.title}
                  {post.featured ? (
                    <span
                      className="ml-2 text-[10px] font-mono"
                      style={{ color: "var(--accent-amber)" }}
                    >
                      destaque
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3" style={{ color: "var(--text-2)" }}>
                  {CATEGORIES[post.category].label}
                </td>
                <td
                  className="px-4 py-3 font-mono text-[12px]"
                  style={{ color: "var(--text-3)" }}
                >
                  {post.date}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-4">
                    <Link
                      href={`/admin/posts/${post.id}/edit`}
                      className="text-[12.5px] font-mono"
                      style={{ color: "var(--text-2)" }}
                    >
                      editar
                    </Link>
                    <DeletePostButton id={post.id} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
