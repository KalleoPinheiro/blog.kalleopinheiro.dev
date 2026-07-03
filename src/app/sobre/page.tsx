import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Sobre — blog.kalleopinheiro.dev",
  description:
    "Quem escreve este blog, o que ele cobre e como o conteúdo é produzido.",
};

export default function SobrePage() {
  return (
    <main className="max-w-[720px] mx-auto px-6 pt-12 pb-20">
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
          engenharia, IA e sistemas, escrevendo de São Paulo, BR. Este é um
          caderno público sobre construção de software com React, TypeScript e
          LLMs: notas sobre engenharia, IA e os atalhos que quase funcionam.
        </p>
        <p>
          Escrevo devagar, pensando em textos que durem mais que um ciclo de
          hype. Os temas orbitam arquitetura de sistemas, React Server
          Components, prompts em produção e o dia a dia de manter software vivo.
        </p>
        <p>
          Parte da curadoria de pautas passa por um pipeline de IA que descobre
          artigos, propõe ideias e prepara rascunhos — mas nada é publicado sem
          revisão e aprovação humana.
        </p>
      </div>

      <div
        className="mt-10 pt-6 flex items-center gap-5 text-[12px] font-mono"
        style={{
          color: "var(--text-2)",
          borderTop: "1px dashed var(--border)",
        }}
      >
        <a href="https://github.com/" style={{ opacity: 0.8 }}>
          GITHUB
        </a>
        <a href="https://x.com/" style={{ opacity: 0.8 }}>
          X / TWITTER
        </a>
        <a href="https://linkedin.com/" style={{ opacity: 0.8 }}>
          LINKEDIN
        </a>
        <Link href="/rss.xml" style={{ opacity: 0.8 }}>
          RSS
        </Link>
      </div>
    </main>
  );
}
