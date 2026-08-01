import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { Header } from "@/components/Header";
import { ThemeProvider } from "@/components/ThemeProvider";

/**
 * O `ThemeToggle` da lib lê o contexto do `ThemeProvider` e lança sem ele.
 * Na aplicação o Header sempre roda dentro do provider (`app/layout.tsx`), então
 * o teste reproduz esse aninhamento em vez de mockar o contexto.
 */
function renderWithTheme(ui: ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe("Dado o Header", () => {
  it("Deve renderizar a navegação principal", () => {
    // Arrange & Act
    renderWithTheme(<Header />);

    // Assert
    expect(screen.getByRole("link", { name: "Posts" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "Tags" })).toHaveAttribute(
      "href",
      "/tags",
    );
    expect(screen.getByRole("link", { name: "Sobre" })).toHaveAttribute(
      "href",
      "/sobre",
    );
    expect(screen.getByRole("link", { name: "RSS" })).toHaveAttribute(
      "href",
      "/rss.xml",
    );
  });

  it("Deve usar as classes do design system", () => {
    // Arrange & Act
    const { container } = renderWithTheme(<Header />);

    // Assert
    expect(container.querySelector(".sv-header")).not.toBeNull();
    expect(container.querySelector(".sv-header__nav")).not.toBeNull();
  });

  it("Deve manter o alternador de tema nas ações", () => {
    // Arrange & Act
    const { container } = renderWithTheme(<Header />);

    // Assert — o toggle agora vem da lib, mas segue dentro do slot de ações.
    const actions = container.querySelector(".sv-header__actions");
    expect(actions?.querySelector("button")).not.toBeNull();
  });

  it("Deve manter o botão de busca, que a lib não cobre", () => {
    // Arrange & Act
    renderWithTheme(<Header />);

    // Assert
    expect(
      screen.getByRole("button", { name: /buscar posts/i }),
    ).toBeInTheDocument();
  });
});
