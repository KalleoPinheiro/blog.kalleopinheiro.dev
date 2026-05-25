import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 group">
      <div
        className="relative w-7 h-7 rounded-md gradient-border flex items-center justify-center"
        style={{ background: "var(--surface)" }}
      >
        <span
          className="font-display font-bold text-[13px]"
          style={{ color: "var(--text)" }}
        >
          k.
        </span>
      </div>
      <div className="leading-none">
        <div
          className="font-display font-semibold text-[14px] tracking-tight"
          style={{ color: "var(--text)" }}
        >
          blog
          <span style={{ color: "var(--text-3)" }}>.</span>
          kalleopinheiro
          <span style={{ color: "var(--text-3)" }}>.</span>
          dev
        </div>
      </div>
    </Link>
  );
}
