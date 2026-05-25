"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const NAV = [
  { href: "/", label: "Posts" },
  { href: "/tags", label: "Tags" },
  { href: "/sobre", label: "Sobre" },
  { href: "/rss.xml", label: "RSS" },
];

export function Header() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 8);
    fn();
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 ${scrolled ? "glass" : ""}`}
      style={{ borderBottom: scrolled ? "" : "1px solid transparent" }}
    >
      <div className="max-w-[1200px] mx-auto px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden md:flex items-center gap-6">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-[13px] transition-colors"
                style={{ color: "var(--text-2)" }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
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
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
