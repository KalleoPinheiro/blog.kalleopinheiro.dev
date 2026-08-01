import { footer, footerClasses } from "@still-void/ui";

const LINKS = [
  { href: "https://github.com/", label: "GITHUB" },
  { href: "https://x.com/", label: "X / TWITTER" },
  { href: "https://linkedin.com/", label: "LINKEDIN" },
  { href: "/rss.xml", label: "RSS" },
];

/**
 * Classes do `Footer` do design system, na mesma composição em duas camadas do
 * Header: a borda superior atravessa a viewport e o conteúdo fica nos 1200px do
 * blog (`.sv-footer` não centraliza sozinho — a lib deixa o container para o
 * consumidor). A borda do `.sv-footer` é anulada porque quem a desenha é o
 * elemento externo; sem isso apareceriam duas linhas.
 *
 * O bloco de assinatura (marca + descrição) não tem equivalente na lib.
 */
export function Footer() {
  return (
    <footer className="mt-32" style={{ borderTop: "1px solid var(--border)" }}>
      <div
        className={`${footer()} max-w-[1200px] mx-auto`}
        style={{ borderTop: "none" }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-7 h-7 rounded-md gradient-border flex items-center justify-center"
            style={{ background: "var(--surface)" }}
          >
            <span
              className="font-display font-bold text-[13px]"
              style={{ color: "var(--text)" }}
            >
              k.
            </span>
          </div>
          <div>
            <div
              className="text-[13px] font-display font-medium"
              style={{ color: "var(--text)" }}
            >
              kalleo pinheiro
            </div>
            <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
              Engenharia · IA · Sistemas — São Paulo, BR
            </div>
          </div>
        </div>
        <div className={footerClasses.links}>
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} className={footerClasses.link}>
              {link.label}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
