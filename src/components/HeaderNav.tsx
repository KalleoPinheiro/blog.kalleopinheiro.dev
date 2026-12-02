"use client";

import { headerClasses, Icon } from "@still-void/ui/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Posts" },
  { href: "/tags", label: "Tags" },
  { href: "/sobre", label: "Sobre" },
  { href: "/rss.xml", label: "RSS" },
];

export function HeaderNav() {
  const pathname = usePathname();

  return (
    <details className={headerClasses.navToggle}>
      <summary className={headerClasses.navSummary} aria-label="Menu">
        <Icon name="menu" />
      </summary>
      <nav className={headerClasses.nav}>
        {NAV.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/" || pathname?.startsWith("/posts/")
              : pathname === item.href || pathname?.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? headerClasses.linkActive : headerClasses.link}
              aria-current={active ? "page" : undefined}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </details>
  );
}
