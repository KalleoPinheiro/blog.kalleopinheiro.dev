import type { Metadata } from "next";
import Link from "next/link";
import { siteJsonLd } from "@/lib/content/seo";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Sobre",
  description:
    "Quem escreve este blog, o que ele cobre e como um texto é publicado.",
  alternates: { canonical: "/sobre" },
};

const LINKS = [
  { href: site.social.github, label: "GITHUB" },
  { href: site.social.linkedin, label: "LINKEDIN" },
  { href: "/rss.xml", label: "RSS" },
];

export default function SobrePage() {
  return (
    <main className="max-w-[720px] mx-auto px-6 pt-12 pb-20">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD escapa "<" em siteJsonLd
        dangerouslySetInnerHTML={{ __html: siteJsonLd() }}
      />
      <div
        className="font-mono text-[11px] uppercase tracking-wider mb-3"
        style={{ color: "var(--text-3)" }}
      >
        /sobre
      </div>
      <h1
        className="font-display font-semibold text-[28px] mb-8"
        style={{ color: "var(--text)" }}
      >
        Sobre este blog
      </h1>

      <div
        className="space-y-5 text-[15px] leading-relaxed"
        style={{ color: "var(--text-2)" }}
      >
        <p>
          Sou <span style={{ color: "var(--text)" }}>Kalleo Pinheiro</span> —
          engenharia, IA e sistemas, escrevendo de {site.location}, BR. Este é
          um caderno público sobre construção de software com React, TypeScript
          e LLMs: notas sobre engenharia, IA e os atalhos que quase funcionam.
        </p>
        <p>
          Escrevo devagar, pensando em textos que durem mais que um ciclo de
          hype. Os temas orbitam arquitetura de sistemas, React Server
          Components, prompts em produção e o dia a dia de manter software vivo.
        </p>
        <p>
          Um texto novo entra como um arquivo MDX no repositório. O preview da
          Vercel é a revisão; o merge publica. A curadoria de pautas acontece
          fora daqui — o site só guarda o que ficou.
        </p>
      </div>

      <div
        className="mt-10 pt-6 flex items-center gap-5 text-[12px] font-mono"
        style={{
          borderTop: "1px dashed var(--border)",
        }}
      >
        {LINKS.map((link) =>
          link.href.startsWith("/") ? (
            <Link
              key={link.href}
              href={link.href}
              style={{ color: "var(--text)" }}
            >
              {link.label}
            </Link>
          ) : (
            <a
              key={link.href}
              href={link.href}
              style={{ color: "var(--text)" }}
            >
              {link.label}
            </a>
          ),
        )}
      </div>
    </main>
  );
}
