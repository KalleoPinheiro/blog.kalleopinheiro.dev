import type { ReactNode } from "react";

type CalloutKind = "note" | "warn" | "aha";

const KIND_MAP: Record<CalloutKind, { dot: string; label: string }> = {
  note: { dot: "var(--accent-cyan)", label: "nota" },
  warn: { dot: "var(--accent-amber)", label: "cuidado" },
  aha: { dot: "var(--accent-violet)", label: "insight" },
};

interface CalloutProps {
  kind?: CalloutKind;
  children: ReactNode;
}

export function Callout({ kind = "note", children }: CalloutProps) {
  const m = KIND_MAP[kind];
  return (
    <div
      className="my-7 p-5 rounded-lg gradient-border"
      style={{ background: "var(--surface)" }}
    >
      <div
        className="font-mono text-[11px] uppercase tracking-wider mb-2 flex items-center gap-2"
        style={{ color: "var(--text-3)" }}
      >
        <span className="dot" style={{ background: m.dot }} />
        {m.label}
      </div>
      <div
        className="text-[15px] leading-relaxed"
        style={{ color: "var(--text)" }}
      >
        {children}
      </div>
    </div>
  );
}
