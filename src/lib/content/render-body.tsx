import { compileMDX } from "next-mdx-remote/rsc";
import type { ReactNode } from "react";
import { mdxComponents } from "./mdx-components";
import { remarkCodeMeta } from "./remark-code-meta";

export async function renderPostBody(source: string): Promise<ReactNode> {
  const { content } = await compileMDX({
    source,
    components: mdxComponents,
    options: {
      parseFrontmatter: false,
      mdxOptions: { remarkPlugins: [remarkCodeMeta] },
    },
  });
  return content;
}
