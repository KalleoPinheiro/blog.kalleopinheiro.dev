import {
  SidebarSection,
  Sidebar as StillVoidSidebar,
} from "@still-void/ui/react";
import Link from "next/link";
import { getVisiblePosts } from "@/lib/content/load";
import { summarizeTags } from "@/lib/tags";

/**
 * Estrutura vem do `Sidebar`/`SidebarSection` do design system; o conteúdo
 * (/now, nuvem de tags, newsletter) é do blog e entra como children.
 */
export function Sidebar() {
  const tags = summarizeTags(getVisiblePosts());

  return (
    <StillVoidSidebar>
      <SidebarSection title="/now">
        <p
          className="text-[13.5px] leading-relaxed"
          style={{ color: "var(--text-2)" }}
        >
          Escrevendo um livro curto sobre{" "}
          <span style={{ color: "var(--text)" }}>
            arquitetura de prompts em produção
          </span>
          . Os posts daqui entram como MDX, num pull request.
        </p>
      </SidebarSection>

      <SidebarSection title="Tags">
        <div className="flex flex-wrap gap-2">
          {tags.map(({ tag, slug }) => (
            <Link
              key={slug}
              href={`/tags/${encodeURIComponent(slug)}`}
              className="px-2.5 py-1 rounded-md text-[12px] gradient-border card-hover"
              style={{ background: "var(--surface)", color: "var(--text-2)" }}
            >
              {tag}
            </Link>
          ))}
        </div>
      </SidebarSection>

      <SidebarSection title="Newsletter quinzenal">
        <p className="text-[12.5px] mb-4" style={{ color: "var(--text-2)" }}>
          1 ensaio + 3 links curados. Sem spam, sem afiliados.
        </p>
        <form className="flex gap-2" action="#" method="post">
          <input
            type="email"
            name="email"
            placeholder="seu@email.dev"
            aria-label="Seu e-mail"
            className="flex-1 h-9 px-3 rounded-md text-[12.5px] focus:outline-none"
            style={{
              background: "var(--bg-elev)",
              color: "var(--text)",
              border: "1px solid var(--border)",
            }}
          />
          <button
            type="submit"
            className="h-9 px-3 rounded-md text-[12.5px] font-medium"
            style={{ background: "var(--text)", color: "var(--bg)" }}
          >
            Assinar
          </button>
        </form>
      </SidebarSection>
    </StillVoidSidebar>
  );
}
