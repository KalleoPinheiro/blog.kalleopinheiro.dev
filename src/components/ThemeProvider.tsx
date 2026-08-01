"use client";

import { ThemeProvider as StillVoidThemeProvider } from "@still-void/ui/react/client";
import { THEME_STORAGE_KEY } from "@/lib/theme";

/**
 * Wrapper fino sobre o `ThemeProvider` do design system, só para fixar a chave
 * de persistência num lugar só (ver `@/lib/theme`). O provider da lib dirige
 * `data-theme` e `data-accent` no `<html>` pelo `ThemeManager`; os dois
 * atributos também são renderizados no servidor em `app/layout.tsx`, então o
 * primeiro paint já sai correto.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <StillVoidThemeProvider
      defaultMode="dark"
      defaultAccent="cyan"
      storageKey={THEME_STORAGE_KEY}
    >
      {children}
    </StillVoidThemeProvider>
  );
}
