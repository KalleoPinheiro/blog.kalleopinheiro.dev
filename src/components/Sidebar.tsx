import {
  SidebarSection,
  Sidebar as StillVoidSidebar,
} from "@still-void/ui/react";
import Link from "next/link";
import { getVisiblePosts } from "@/lib/content/load";
import { site } from "@/lib/site";
import { summarizeTags } from "@/lib/tags";

/**
 * Estrutura vem do `Sidebar`/`SidebarSection` do design system; o conteúdo
 * (/now, nuvem de tags, RSS e LinkedIn) é do blog e entra como children.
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

      <SidebarSection title="Acompanhe">
        <p className="text-[12.5px] mb-4" style={{ color: "var(--text-2)" }}>
          Não mantenho lista de e-mail. O texto novo sai no RSS, e o comentário
          curto sai no LinkedIn.
        </p>
        <div className="flex gap-4 text-[12px] font-mono">
          <Link href="/rss.xml" style={{ color: "var(--text)" }}>
            RSS
          </Link>
          <a href={site.social.linkedin} style={{ color: "var(--text)" }}>
            LinkedIn
          </a>
        </div>
      </SidebarSection>
    </StillVoidSidebar>
  );
}
