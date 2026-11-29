import type { ReactNode } from "react";
import { H2, InlineCode, Lead, P } from "@/components/article-prose";
import { Callout } from "@/components/Callout";
import { CodeBlock } from "@/components/CodeBlock";
import { slugifyHeading } from "./text";

function textContent(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (node && typeof node === "object" && "props" in node) {
    const element = node as { props?: { children?: ReactNode } };
    return textContent(element.props?.children);
  }
  return "";
}

function MarkdownH2({ id, children }: { id?: string; children?: ReactNode }) {
  const label = textContent(children).trim();
  const headingId = id && id.length > 0 ? id : slugifyHeading(label);
  return <H2 id={headingId}>{children}</H2>;
}

function fenceProps(children: ReactNode): {
  filename: string;
  lang: string;
  highlight: number[];
  code: string;
} | null {
  const child = Array.isArray(children) ? children[0] : children;
  if (!child || typeof child !== "object" || !("props" in child)) return null;
  const props = (
    child as {
      props?: {
        className?: string;
        children?: ReactNode;
        "data-filename"?: string;
        "data-highlight"?: string;
      };
    }
  ).props;
  if (!props) return null;
  const lang = props.className?.replace("language-", "") ?? "text";
  const highlight = (props["data-highlight"] ?? "")
    .split(",")
    .map((line) => Number(line))
    .filter((line) => Number.isInteger(line) && line > 0);
  return {
    filename: props["data-filename"] || lang,
    lang,
    highlight,
    code: textContent(props.children),
  };
}

/** Fences render through the same CodeBlock the design system styles. */
function MarkdownPre({ children }: { children?: ReactNode }) {
  const fence = fenceProps(children);
  if (!fence) return <pre>{children}</pre>;
  return (
    <CodeBlock
      filename={fence.filename}
      lang={fence.lang}
      highlight={fence.highlight}
    >
      {fence.code}
    </CodeBlock>
  );
}

export const mdxComponents = {
  Lead,
  H2,
  P,
  InlineCode,
  Callout,
  CodeBlock,
  h2: MarkdownH2,
  pre: MarkdownPre,
};
