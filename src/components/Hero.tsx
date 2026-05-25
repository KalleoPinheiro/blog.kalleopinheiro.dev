export function Hero() {
  return (
    <section className="relative pt-16 pb-12 overflow-hidden">
      <div className="absolute inset-0 hero-grid pointer-events-none" />
      <div className="relative max-w-[1200px] mx-auto px-6">
        <div
          className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider mb-5"
          style={{ color: "var(--text-3)" }}
        >
          <span
            className="inline-block w-1.5 h-1.5 rounded-full animate-pulse"
            style={{ background: "var(--accent)" }}
          />
          <span>blog · v3 · escrevendo desde 2019</span>
        </div>
        <h1
          className="font-display font-semibold text-[44px] md:text-[58px] leading-[1.02] tracking-tight max-w-[860px]"
          style={{ color: "var(--text)", textWrap: "balance" }}
        >
          Notas sobre engenharia, IA e os atalhos que{" "}
          <span style={{ color: "var(--text-3)" }}>quase</span> funcionam.
        </h1>
        <p
          className="mt-5 text-[16px] md:text-[17px] max-w-[640px] leading-relaxed"
          style={{ color: "var(--text-2)" }}
        >
          Um caderno público sobre construção de software com React, TypeScript
          e LLMs — escrito devagar, pensado para durar mais que um ciclo de
          hype.
        </p>
      </div>
    </section>
  );
}
