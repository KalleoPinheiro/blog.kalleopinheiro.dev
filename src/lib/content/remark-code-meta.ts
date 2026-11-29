/**
 * Copies `title="..."` and `highlight=1,2` from a code fence into data
 * attributes on the `<code>` element. Expression children on a custom
 * `<CodeBlock>` are dropped by the RSC MDX compiler when the sample contains
 * JSX, so fences are how code reaches the page.
 */
interface MdNode {
  type: string;
  meta?: string | null;
  children?: MdNode[];
  data?: { hProperties?: Record<string, string> };
}

function visit(node: MdNode): void {
  if (node.type === "code") {
    const meta = node.meta ?? "";
    const title = /title="([^"]+)"/.exec(meta)?.[1] ?? "";
    const highlight = /highlight=([0-9,]+)/.exec(meta)?.[1] ?? "";
    node.data = {
      ...node.data,
      hProperties: {
        ...node.data?.hProperties,
        "data-filename": title,
        "data-highlight": highlight,
      },
    };
  }
  for (const child of node.children ?? []) visit(child);
}

export function remarkCodeMeta() {
  return (tree: MdNode) => {
    visit(tree);
  };
}
