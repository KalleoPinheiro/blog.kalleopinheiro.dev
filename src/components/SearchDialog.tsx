"use client";

import { Icon } from "@still-void/ui/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@still-void/ui/react/client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { SearchDocument } from "@/lib/search/documents";
import type { SearchHit } from "@/lib/search/query";
import { highlightParts } from "@/lib/search/text";

function Highlight({ text, query }: { text: string; query: string }) {
  let offset = 0;
  return (
    <>
      {highlightParts(text, query).map((part) => {
        const key = `${offset}:${part.text}`;
        offset += part.text.length;
        return part.match ? (
          <mark
            key={key}
            style={{
              background:
                "color-mix(in srgb, var(--sv-accent) 28%, transparent)",
              color: "var(--sv-text)",
            }}
          >
            {part.text}
          </mark>
        ) : (
          <span key={key}>{part.text}</span>
        );
      })}
    </>
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}

export function SearchDialog({
  documents,
}: {
  documents?: readonly SearchDocument[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState<readonly SearchDocument[] | null>(
    documents ?? null,
  );
  const [hits, setHits] = useState<readonly SearchHit[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const listId = useId();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "k") {
        event.preventDefault();
        setOpen(true);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTypingTarget(event.target)
      ) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open || loaded || documents) return;
    let cancelled = false;
    fetch("/search-index.json")
      .then((response) => response.json() as Promise<SearchDocument[]>)
      .then((data) => {
        if (!cancelled) setLoaded(data);
      })
      .catch(() => {
        if (!cancelled) setLoaded([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, loaded, documents]);

  useEffect(() => {
    const source = documents ?? loaded;
    if (!source) return;
    let cancelled = false;
    const trimmed = query.trim();
    if (!trimmed) {
      setHits([]);
      return;
    }
    void import("@/lib/search/query").then(({ searchDocuments }) => {
      if (!cancelled) setHits(searchDocuments(source, trimmed));
    });
    return () => {
      cancelled = true;
    };
  }, [documents, loaded, query]);

  function focusItem(index: number) {
    const items = itemRefs.current;
    const next = Math.max(0, Math.min(index, items.length - 1));
    items[next]?.focus();
  }

  const trimmed = query.trim();
  const waiting = open && !documents && !loaded;
  const empty = trimmed.length > 0 && !waiting && hits.length === 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center justify-center gap-2 h-8 w-8 md:w-auto md:px-3 rounded-md text-[12px]"
          style={{
            background: "var(--sv-surface)",
            color: "var(--sv-text-2)",
            border: "1px solid var(--sv-border)",
          }}
        >
          <Icon name="search" />
          <span className="sv-sr-only md:hidden">Buscar posts</span>
          <span className="hidden md:inline">Buscar posts</span>
          <span
            className="hidden md:inline font-mono text-[10px] px-1.5 py-0.5 rounded"
            style={{
              background: "var(--sv-surface-2)",
              color: "var(--sv-text-3)",
            }}
          >
            ⌘K
          </span>
        </button>
      </DialogTrigger>
      <DialogContent
        closeLabel="Fechar busca"
        style={{
          width: "min(32rem, calc(100vw - 2rem))",
          maxWidth: "calc(100vw - 2rem)",
          boxSizing: "border-box",
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Buscar posts</DialogTitle>
          <DialogDescription>
            Título, tags ou um trecho. Acentos não importam.
          </DialogDescription>
        </DialogHeader>
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && hits.length > 0) {
              event.preventDefault();
              focusItem(0);
            }
          }}
          placeholder="Buscar posts"
          aria-label="Buscar posts"
          aria-controls={listId}
          autoComplete="off"
          className="w-full h-10 px-3 rounded-md text-[14px]"
          style={{
            background: "var(--sv-surface-2)",
            color: "var(--sv-text)",
            border: "1px solid var(--sv-border)",
          }}
        />
        <div aria-live="polite">
          {waiting ? (
            <p className="text-[13px]" style={{ color: "var(--sv-text-3)" }}>
              Carregando o índice…
            </p>
          ) : null}
          {empty ? (
            <p className="text-[13px]" style={{ color: "var(--sv-text-2)" }}>
              Nenhum post encontrado.
            </p>
          ) : null}
        </div>
        <ul id={listId} className="flex flex-col gap-2">
          {hits.map((hit, index) => (
            <li key={hit.slug}>
              <Link
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                href={hit.href}
                onClick={() => setOpen(false)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    focusItem(index + 1);
                  }
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    if (index === 0) inputRef.current?.focus();
                    else focusItem(index - 1);
                  }
                }}
                className="block rounded-md px-3 py-2"
                style={{ border: "1px solid var(--sv-border)" }}
              >
                <span
                  className="block text-[14px] font-medium"
                  style={{ color: "var(--sv-text)" }}
                >
                  <Highlight text={hit.title} query={trimmed} />
                </span>
                <span
                  className="block text-[12px] mt-1"
                  style={{ color: "var(--sv-text-2)" }}
                >
                  <Highlight text={hit.summary} query={trimmed} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
