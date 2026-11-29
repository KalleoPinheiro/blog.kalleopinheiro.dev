import Link from "next/link";

export default function NotFound() {
  return (
    <main className="max-w-[720px] mx-auto px-6 pt-16 pb-20">
      <div
        className="font-mono text-[11px] uppercase tracking-wider mb-3"
        style={{ color: "var(--text-3)" }}
      >
        404
      </div>
      <h1
        className="font-display font-semibold text-[28px] mb-4"
        style={{ color: "var(--text)" }}
      >
        Esse texto não está aqui.
      </h1>
      <p className="text-[15px] mb-8" style={{ color: "var(--text-2)" }}>
        O endereço não corresponde a um post publicado.
      </p>
      <Link
        href="/"
        className="text-[13px] font-mono"
        style={{ color: "var(--text)" }}
      >
        voltar para posts
      </Link>
    </main>
  );
}
