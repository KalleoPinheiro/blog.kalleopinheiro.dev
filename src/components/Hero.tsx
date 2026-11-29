import { hero, heroClasses } from "@still-void/ui/react";

/**
 * Usa as classes do `Hero` do design system em vez do componente React: a prop
 * `title` da lib é `string`, e o título do blog tem marcação inline ("quase"
 * em outro tom).
 *
 * O fundo quadriculado (`.hero-grid`) não existe na lib e atravessa a viewport;
 * o conteúdo fica no container de 1200px, como no resto do blog.
 */
export function Hero() {
  return (
    <section className={`${hero()} relative overflow-hidden`}>
      <div className="absolute inset-0 hero-grid pointer-events-none" />
      <div className="relative max-w-[1200px] mx-auto px-6 flex flex-col gap-4">
        <span className={heroClasses.eyebrow}>
          <span
            className="inline-block w-1.5 h-1.5 rounded-full animate-pulse mr-2 align-middle"
            style={{ background: "var(--sv-accent)" }}
          />
          blog · v3 · escrevendo desde 2019
        </span>
        <h1 className={heroClasses.title}>
          Notas sobre engenharia, IA e os atalhos que{" "}
          <span style={{ color: "var(--sv-text-3)" }}>quase</span> funcionam.
        </h1>
        <p className={heroClasses.description}>
          Um caderno público sobre construção de software com React, TypeScript
          e LLMs — escrito devagar, pensado para durar mais que um ciclo de
          hype.
        </p>
      </div>
    </section>
  );
}
