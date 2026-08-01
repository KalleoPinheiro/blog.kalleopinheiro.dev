import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Hero } from "@/components/Hero";

describe("Dado o Hero", () => {
  it("Deve exibir o título completo", () => {
    // Arrange & Act
    render(<Hero />);

    // Assert — o título tem marcação inline ("quase" destacado), então é
    // conferido pelo heading inteiro, não por um nó de texto.
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /atalhos que quase funcionam/i,
      }),
    ).toBeInTheDocument();
  });

  it("Deve exibir a sobrancelha e a descrição", () => {
    // Arrange & Act
    render(<Hero />);

    // Assert
    expect(screen.getByText(/escrevendo desde 2019/i)).toBeInTheDocument();
    expect(screen.getByText(/caderno público/i)).toBeInTheDocument();
  });

  it("Deve usar as classes do design system", () => {
    // Arrange & Act
    const { container } = render(<Hero />);

    // Assert
    expect(container.querySelector(".sv-hero")).not.toBeNull();
    expect(container.querySelector(".sv-hero__title")).not.toBeNull();
  });

  it("Deve manter o fundo quadriculado, que a lib não cobre", () => {
    // Arrange & Act
    const { container } = render(<Hero />);

    // Assert
    expect(container.querySelector(".hero-grid")).not.toBeNull();
  });
});
