"use client";

import { header, headerClasses, Icon } from "@still-void/ui/react";
import { ThemeToggle, useTheme } from "@still-void/ui/react/client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";

const NAV = [
  { href: "/", label: "Posts" },
  { href: "/tags", label: "Tags" },
  { href: "/sobre", label: "Sobre" },
  { href: "/rss.xml", label: "RSS" },
];

/**
 * Classes do `Header` do design system + `next/link` na navegação (o componente
 * React da lib renderiza `<a>` puro).
 *
 * A composição é em duas camadas de propósito: `.sv-header` posiciona os três
 * blocos (marca / navegação / ações) mas **não** centraliza — a lib deixa o
 * container para o consumidor. Então o `<header>` externo fica full-bleed, só
 * com o vidro (`.sv-glass`) atravessando a viewport, e o `.sv-header` vai no
 * elemento interno, limitado aos 1200px do blog.
 *
 * O botão de busca não existe na lib e entra no slot de ações.
 */
export function Header() {
  const pathname = usePathname();
  const { mode } = useTheme();
  const themeWord = mode === "dark" ? "Light" : "Dark";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 8);
    fn();
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  return (
    <header className={`sticky top-0 z-40 ${scrolled ? "sv-glass" : ""}`}>
      {/* `glass: false` porque o vidro já está na barra externa, full-bleed. */}
      <div className={`${header({ glass: false })} max-w-[1200px] mx-auto`}>
        <Logo />
        <details className={headerClasses.navToggle}>
          <summary className={headerClasses.navSummary} aria-label="Menu">
            <Icon name="menu" />
          </summary>
          <nav className={headerClasses.nav}>
            {NAV.map((item) => {
              // "Posts" (href "/") também fica ativo numa página de post
              // individual (/posts/[slug]); os demais itens ficam ativos em
              // qualquer rota filha (ex.: "Tags" em /tags/react).
              const active =
                item.href === "/"
                  ? pathname === "/" || pathname?.startsWith("/posts/")
                  : pathname === item.href ||
                    pathname?.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    active ? headerClasses.linkActive : headerClasses.link
                  }
                  aria-current={active ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </details>
        <div className={headerClasses.actions}>
          <button
            type="button"
            aria-disabled="true"
            title="Busca ainda não está disponível"
            onClick={(event) => event.preventDefault()}
            className="hidden md:flex items-center gap-2 px-3 h-8 rounded-md text-[12px] gradient-border card-hover"
            style={{ background: "var(--surface)", color: "var(--text-2)" }}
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
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            Buscar posts
            <span
              className="font-mono text-[10px] px-1.5 py-0.5 rounded ml-3"
              style={{ background: "var(--surface-2)", color: "var(--text-3)" }}
            >
              ⌘K
            </span>
          </button>
          <ThemeToggle aria-label={`${themeWord}. Alternar tema`} />
        </div>
      </div>
    </header>
  );
}
