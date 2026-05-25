"use client";

import { useState } from "react";

interface CodeBlockProps {
  filename: string;
  lang?: string;
  highlight?: number[];
  children: string;
}

const KEYWORDS = [
  "import",
  "from",
  "export",
  "default",
  "const",
  "let",
  "var",
  "function",
  "return",
  "await",
  "async",
  "if",
  "else",
  "for",
  "of",
  "in",
  "new",
  "class",
  "extends",
  "interface",
  "type",
  "as",
  "use",
  "typeof",
  "true",
  "false",
  "null",
  "undefined",
];

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function tokenize(line: string): string {
  let s = escapeHtml(line);
  s = s.replace(/(\/\/.*)$/g, '<span class="tok-com">$1</span>');
  s = s.replace(
    /('[^']*'|"[^"]*"|`[^`]*`)/g,
    '<span class="tok-str">$1</span>',
  );
  s = s.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
  s = s.replace(
    new RegExp(`\\b(${KEYWORDS.join("|")})\\b`, "g"),
    '<span class="tok-key">$1</span>',
  );
  s = s.replace(
    /(&lt;\/?)([A-Za-z][\w.]*)/g,
    '$1<span class="tok-tag">$2</span>',
  );
  s = s.replace(/\b([a-zA-Z_$][\w$]*)\(/g, '<span class="tok-fn">$1</span>(');
  return s || "&nbsp;";
}

export function CodeBlock({
  filename,
  lang = "tsx",
  highlight = [],
  children,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const raw = children.replace(/\n$/, "");
  const lines = raw.split("\n");

  function copy() {
    navigator.clipboard?.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div
      className="code-block gradient-border rounded-lg overflow-hidden my-6"
      style={{ background: "var(--surface)" }}
    >
      <div
        className="flex items-center justify-between px-3 h-9 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-2">
          <span
            className="font-mono text-[11px]"
            style={{ color: "var(--text-3)" }}
          >
            {lang}
          </span>
          <span className="w-px h-3" style={{ background: "var(--border)" }} />
          <span
            className="font-mono text-[11.5px]"
            style={{ color: "var(--text-2)" }}
          >
            {filename}
          </span>
        </div>
        <button
          type="button"
          onClick={copy}
          className="font-mono text-[11px] px-2 py-1 rounded transition-colors"
          style={{ color: copied ? "var(--accent)" : "var(--text-3)" }}
        >
          {copied ? "✓ copiado" : "copiar"}
        </button>
      </div>
      <div className="px-0 py-4 overflow-auto">
        <pre
          className="font-mono text-[13px] leading-[1.7]"
          style={{ margin: 0 }}
        >
          <code>
            {lines.map((line, i) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: code line index is stable per render
                key={i}
                className="flex"
                style={{
                  background: highlight.includes(i + 1)
                    ? "color-mix(in oklab, var(--accent) 8%, transparent)"
                    : "transparent",
                }}
              >
                <span
                  className="select-none font-mono text-right pr-4 pl-4 w-12 shrink-0"
                  style={{ color: "var(--text-3)" }}
                >
                  {i + 1}
                </span>
                <span
                  className="pr-4 whitespace-pre"
                  // biome-ignore lint/security/noDangerouslySetInnerHtml: tokenizer escapes input
                  dangerouslySetInnerHTML={{ __html: tokenize(line) }}
                />
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
