import type { ReactNode } from "react";

interface IdProps {
  id: string;
  children: ReactNode;
}

interface ChildrenProps {
  children: ReactNode;
}

export function H2({ id, children }: IdProps) {
  return (
    <h2
      id={id}
      className="font-display font-semibold text-[26px] tracking-tight mt-14 mb-4 scroll-mt-24 group flex items-baseline gap-2"
      style={{ color: "var(--text)" }}
    >
      {children}
      <a
        href={`#${id}`}
        className="anchor-link opacity-0 group-hover:opacity-100 text-[15px] font-mono transition-opacity"
        aria-label="Link permanente para esta seção"
      >
        #
      </a>
    </h2>
  );
}

export function P({ children }: ChildrenProps) {
  return (
    <p
      className="text-[16.5px] leading-[1.75] my-5"
      style={{ color: "var(--text)" }}
    >
      {children}
    </p>
  );
}

export function Lead({ children }: ChildrenProps) {
  return (
    <p
      className="text-[19px] leading-[1.6] mt-8 mb-10"
      style={{ color: "var(--text-2)" }}
    >
      {children}
    </p>
  );
}

export function InlineCode({ children }: ChildrenProps) {
  return (
    <span className="font-mono text-[14px]" style={{ color: "var(--text)" }}>
      {children}
    </span>
  );
}
