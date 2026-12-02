"use client";

import { ThemeToggle, useTheme } from "@still-void/ui/react/client";

export function HeaderThemeToggle() {
  const { mode } = useTheme();
  const themeWord = mode === "dark" ? "Light" : "Dark";
  return <ThemeToggle aria-label={`${themeWord}. Alternar tema`} />;
}
