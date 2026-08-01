import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryPill } from "@/components/CategoryPill";
import type { CATEGORIES } from "@/lib/posts";

describe("Dado o CategoryPill", () => {
  it("Deve exibir o rótulo da categoria", () => {
    // Arrange & Act
    render(<CategoryPill category="ts" />);

    // Assert
    expect(screen.getByText("TypeScript")).toBeInTheDocument();
  });

  it("Deve usar as classes do design system", () => {
    // Arrange & Act
    const { container } = render(<CategoryPill category="dev" />);

    // Assert
    const pill = container.querySelector(".sv-pill");
    expect(pill).not.toBeNull();
    expect(pill?.querySelector(".sv-pill__dot")).not.toBeNull();
  });

  it("Deve resolver a cor do acento em um valor CSS concreto", () => {
    // Arrange & Act
    const { container } = render(<CategoryPill category="ia" />);

    // Assert — 'violet' vira o oklch canônico da lib, não a string 'violet'.
    const pill = container.querySelector<HTMLElement>(".sv-pill");
    expect(pill?.style.getPropertyValue("--sv-pill-color")).toContain("oklch");
  });

  it("Deve renderizar nada quando a categoria não existe", () => {
    // Arrange & Act — valor vindo do banco pode não estar no mapa.
    const { container } = render(
      <CategoryPill category={"inexistente" as keyof typeof CATEGORIES} />,
    );

    // Assert
    expect(container).toBeEmptyDOMElement();
  });
});
