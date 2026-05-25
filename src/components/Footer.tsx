export function Footer() {
  return (
    <footer className="mt-32 border-t" style={{ borderColor: "var(--border)" }}>
      <div className="max-w-[1200px] mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <div
            className="w-7 h-7 rounded-md gradient-border flex items-center justify-center"
            style={{ background: "var(--surface)" }}
          >
            <span
              className="font-display font-bold text-[13px]"
              style={{ color: "var(--text)" }}
            >
              k.
            </span>
          </div>
          <div>
            <div
              className="text-[13px] font-display font-medium"
              style={{ color: "var(--text)" }}
            >
              kalleo pinheiro
            </div>
            <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
              Engenharia · IA · Sistemas — São Paulo, BR
            </div>
          </div>
        </div>
        <div
          className="flex items-center gap-5 text-[12px] font-mono"
          style={{ color: "var(--text-2)" }}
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
          <a href="/rss.xml" style={{ opacity: 0.8 }}>
            RSS
          </a>
        </div>
      </div>
    </footer>
  );
}
