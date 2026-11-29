/**
 * Renders each post body to HTML for the RSS feed.
 * Plain Node, not the Next.js bundle: App Router rejects `react-dom/server`.
 *
 * stdin:  JSON [{ "slug": string, "body": string }]
 * stdout: JSON [{ "slug": string, "html": string }]
 */

import { readFileSync } from "node:fs";
import { evaluate } from "@mdx-js/mdx";
import { createElement } from "react";
import * as runtime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const posts = JSON.parse(readFileSync(0, "utf8"));

function H2({ id, children }) {
  return createElement("h2", { id }, children);
}

function CodeBlock({ filename, children }) {
  const code = (typeof children === "string" ? children : "").replace(
    /\n$/,
    "",
  );
  return createElement(
    "pre",
    null,
    filename ? createElement("strong", null, filename) : null,
    createElement("code", null, code),
  );
}

const components = {
  Lead: ({ children }) => createElement("p", null, children),
  H2,
  P: ({ children }) => createElement("p", null, children),
  InlineCode: ({ children }) => createElement("code", null, children),
  Callout: ({ children }) => createElement("aside", null, children),
  CodeBlock,
  h2: H2,
};

const rendered = [];
for (const post of posts) {
  const { default: Content } = await evaluate(post.body, {
    ...runtime,
    useMDXComponents: () => components,
  });
  rendered.push({
    slug: post.slug,
    html: renderToStaticMarkup(createElement(Content)),
  });
}

process.stdout.write(JSON.stringify(rendered));
