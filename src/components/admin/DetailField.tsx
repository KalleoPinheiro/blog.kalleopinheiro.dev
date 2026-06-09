/** Labelled read-only field used across the curation detail pages. */
export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2
        className="text-[12px] font-mono uppercase tracking-wider mb-1"
        style={{ color: "var(--text-3)" }}
      >
        {label}
      </h2>
      <p className="text-[14px]" style={{ color: "var(--text)" }}>
        {children}
      </p>
    </div>
  );
}
