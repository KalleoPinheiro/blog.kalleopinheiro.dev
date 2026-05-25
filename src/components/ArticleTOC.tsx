"use client";

import { useEffect, useState } from "react";
import type { TocItem } from "@/lib/posts";

interface ArticleTOCProps {
  items: TocItem[];
}

export function ArticleTOC({ items }: ArticleTOCProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "");

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActiveId(vis[0].target.id);
      },
      { rootMargin: "-30% 0px -55% 0px" },
    );
    items.forEach((it) => {
      const el = document.getElementById(it.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [items]);

  return (
    <nav className="sticky top-24">
      <div
        className="font-mono text-[11px] uppercase tracking-wider mb-4"
        style={{ color: "var(--text-3)" }}
      >
        Neste artigo
      </div>
      <ul className="space-y-2.5">
        {items.map((it) => (
          <li key={it.id}>
            <a
              href={`#${it.id}`}
              className={`pl-3 py-0.5 text-[13px] toc-link ${activeId === it.id ? "active" : ""}`}
            >
              {it.label}
            </a>
          </li>
        ))}
      </ul>
      <div
        className="mt-8 pt-6 space-y-3"
        style={{ borderTop: "1px solid var(--border)" }}
      >
        <button
          type="button"
          className="w-full flex items-center gap-2 text-[12px] font-mono"
          style={{ color: "var(--text-2)" }}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          </svg>
          salvar
        </button>
        <button
          type="button"
          className="w-full flex items-center gap-2 text-[12px] font-mono"
          style={{ color: "var(--text-2)" }}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <path d="M8.59 13.51L15.42 17.49M15.41 6.51L8.59 10.49" />
          </svg>
          compartilhar
        </button>
        <button
          type="button"
          className="w-full flex items-center gap-2 text-[12px] font-mono"
          style={{ color: "var(--text-2)" }}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
          </svg>
          download .md
        </button>
      </div>
    </nav>
  );
}
