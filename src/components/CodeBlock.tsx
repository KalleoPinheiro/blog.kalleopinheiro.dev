import { CodeBlock as StillVoidCodeBlock } from "@still-void/ui/react";
import { CopyButton } from "@still-void/ui/react/client";
import { tokenize } from "@/lib/code-highlight";

interface CodeBlockProps {
  filename: string;
  lang?: string;
  /** Linhas (1-indexadas) que ganham fundo de destaque. */
  highlight?: number[];
  children: string;
}

/**
 * O `CodeBlock` do design system é agnóstico de highlighting: recebe o markup
 * pronto pela prop `rendered`. Passamos o tokenizador do blog
 * (`@/lib/code-highlight`), então a numeração de linhas e o destaque continuam
 * iguais — e o componente virou Server Component: só o `CopyButton` hidrata.
 */
export function CodeBlock({
  filename,
  lang = "tsx",
  highlight = [],
  children,
}: CodeBlockProps) {
  const raw = children.replace(/\n$/, "");
  const lines = raw.split("\n");

  return (
    <StillVoidCodeBlock
      code={raw}
      language={lang}
      filename={filename}
      actions={<CopyButton code={raw} label="copiar" copiedLabel="✓ copiado" />}
      rendered={
        <code>
          {lines.map((line, i) => {
            const highlighted = highlight.includes(i + 1);
            return (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: a posição da linha é a identidade dela
                key={i}
                data-line={i + 1}
                data-highlighted={highlighted ? "true" : undefined}
                className="flex"
                style={{
                  background: highlighted
                    ? "color-mix(in oklab, var(--sv-accent) 8%, transparent)"
                    : "transparent",
                }}
              >
                <span
                  className="select-none text-right pr-4 pl-4 w-12 shrink-0"
                  style={{ color: "var(--sv-text-3)" }}
                >
                  {i + 1}
                </span>
                <span
                  className="pr-4 whitespace-pre"
                  // biome-ignore lint/security/noDangerouslySetInnerHtml: o tokenizador escapa a entrada
                  dangerouslySetInnerHTML={{ __html: tokenize(line) }}
                />
              </div>
            );
          })}
        </code>
      }
    />
  );
}
