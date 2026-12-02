import { headerClasses } from "@still-void/ui/react";
import { HeaderNav } from "./HeaderNav";
import { HeaderShell } from "./HeaderShell";
import { HeaderThemeToggle } from "./HeaderThemeToggle";
import { Logo } from "./Logo";
import { SearchDialog } from "./SearchDialog";

/**
 * Classes do `Header` do design system + `next/link` na navegação.
 *
 * `.sv-header` posiciona marca, navegação e ações, e não centraliza. O
 * `<header>` externo fica full-bleed; o vidro (`.sv-glass`) só entra depois
 * do scroll. Menu, busca e tema são ilhas client. A marca fica no servidor.
 */
export function Header() {
  return (
    <HeaderShell>
      <Logo />
      <HeaderNav />
      <div className={headerClasses.actions}>
        <SearchDialog />
        <HeaderThemeToggle />
      </div>
    </HeaderShell>
  );
}
