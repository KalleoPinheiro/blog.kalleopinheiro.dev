import { Lead as StillVoidLead } from "@still-void/ui/react";
import type { ReactNode } from "react";

interface IdProps {
  id: string;
  children: ReactNode;
}

interface ChildrenProps {
  children: ReactNode;
}

/**
 * Cabeçalho de seção com âncora permanente. Fica local porque o design system
 * não tem o conceito de anchor-link — o resto da tipografia de artigo vem do
 * `<Prose>` da lib, aplicado na página.
 */
export function H2({ id, children }: IdProps) {
  return (
    <h2 id={id} className="scroll-mt-24 group flex items-baseline gap-2">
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

/** Parágrafo comum: o `<Prose>` da lib já estiliza `p` descendente. */
export function P({ children }: ChildrenProps) {
  return <p>{children}</p>;
}

export function Lead({ children }: ChildrenProps) {
  return <StillVoidLead>{children}</StillVoidLead>;
}

export function InlineCode({ children }: ChildrenProps) {
  return <code>{children}</code>;
}
