import Link from "next/link";
import { site } from "@/lib/site";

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
      <div className="leading-none hidden sm:block">
        <div
          className="font-display font-semibold text-[14px] tracking-tight"
          style={{ color: "var(--text)" }}
        >
          {site.name.split(".").map((part, index) =>
            index === 0 ? (
              <span key={part}>{part}</span>
            ) : (
              <span key={part}>
                <span style={{ color: "var(--text-3)" }}>.</span>
                {part}
              </span>
            ),
          )}
        </div>
      </div>
    </Link>
  );
}
