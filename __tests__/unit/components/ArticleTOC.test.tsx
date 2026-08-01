import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ArticleTOC } from "@/components/ArticleTOC";

const ITEMS = [
  { id: "sec-intro", label: "Introdução" },
  { id: "sec-fim", label: "Conclusão" },
];

describe("Dado o ArticleTOC", () => {
  it("Deve usar as classes do design system", () => {
    // Arrange & Act
    const { container } = render(<ArticleTOC items={ITEMS} />);

    // Assert
    expect(container.querySelector(".sv-toc")).not.toBeNull();
  });

  it("Deve renderizar uma âncora por item", () => {
    // Arrange & Act
    render(<ArticleTOC items={ITEMS} />);

    // Assert
    expect(screen.getByRole("link", { name: "Introdução" })).toHaveAttribute(
      "href",
      "#sec-intro",
    );
    expect(screen.getByRole("link", { name: "Conclusão" })).toHaveAttribute(
      "href",
      "#sec-fim",
    );
  });

  it("Deve manter as ações do artigo, que a lib não cobre", () => {
    // Arrange & Act
    render(<ArticleTOC items={ITEMS} />);

    // Assert
    for (const label of ["salvar", "compartilhar", "download .md"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
  });

  it("Deve exibir o cabeçalho da seção", () => {
    // Arrange & Act
    render(<ArticleTOC items={ITEMS} />);

    // Assert
    expect(screen.getByText("Neste artigo")).toBeInTheDocument();
  });
});
