import { TAGS } from "@/lib/posts";

export function Sidebar() {
  return (
    <aside className="space-y-8">
      <div
        className="gradient-border rounded-xl p-5"
        style={{ background: "var(--surface)" }}
      >
        <div
          className="font-mono text-[11px] uppercase tracking-wider mb-3"
          style={{ color: "var(--text-3)" }}
        >
          /now
        </div>
        <p
          className="text-[13.5px] leading-relaxed"
          style={{ color: "var(--text-2)" }}
        >
          Escrevendo um livro curto sobre{" "}
          <span style={{ color: "var(--text)" }}>
            arquitetura de prompts em produção
          </span>
          , e migrando este blog para um pipeline 100% MDX + RSC.
        </p>
      </div>

      <div>
        <div
          className="font-mono text-[11px] uppercase tracking-wider mb-4"
          style={{ color: "var(--text-3)" }}
        >
          Tags
        </div>
        <div className="flex flex-wrap gap-2">
          {TAGS.map((tag) => (
            <a
              key={tag}
              href={`/tags/${tag.toLowerCase()}`}
              className="px-2.5 py-1 rounded-md text-[12px] gradient-border card-hover"
              style={{ background: "var(--surface)", color: "var(--text-2)" }}
            >
              {tag}
            </a>
          ))}
        </div>
      </div>

      <div
        className="gradient-border rounded-xl p-5"
        style={{ background: "var(--surface)" }}
      >
        <div
          className="font-display font-semibold text-[15px] mb-1"
          style={{ color: "var(--text)" }}
        >
          Newsletter quinzenal
        </div>
        <p className="text-[12.5px] mb-4" style={{ color: "var(--text-2)" }}>
          1 ensaio + 3 links curados. Sem spam, sem afiliados.
        </p>
        <form className="flex gap-2" action="#" method="post">
          <input
            type="email"
            name="email"
            placeholder="seu@email.dev"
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
      </div>
    </aside>
  );
}
