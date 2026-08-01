import { ThemeScript } from "@still-void/ui/react";
import type { Metadata } from "next";
import { JetBrains_Mono, Manrope, Sora } from "next/font/google";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { ThemeProvider } from "@/components/ThemeProvider";
import { THEME_STORAGE_KEY } from "@/lib/theme";
// Ordem importa: os tokens e os componentes da lib primeiro, o globals.css
// depois — é ele que declara os aliases legados e os overrides de fonte.
import "@still-void/ui/theme.css";
import "@still-void/ui/style.css";
import "./globals.css";

const sora = Sora({
  variable: "--font-sora",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "blog.kalleopinheiro.dev",
  description:
    "Notas sobre engenharia, IA e os atalhos que quase funcionam — React, TypeScript, LLMs e arquitetura de sistemas.",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      data-theme="dark"
      data-accent="cyan"
      className={`${sora.variable} ${manrope.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Os atributos renderizados no servidor já dão o tema certo para quem
            chega pela primeira vez; este script roda antes da pintura e
            reaplica a preferência de quem já visitou, eliminando o flash de
            tema errado que existia antes. */}
        <ThemeScript storageKey={THEME_STORAGE_KEY} />
      </head>
      <body>
        <ThemeProvider>
          <Header />
          {children}
          <Footer />
        </ThemeProvider>
      </body>
    </html>
  );
}
