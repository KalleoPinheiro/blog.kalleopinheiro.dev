import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Callout } from "@/components/Callout";

describe("Dado o Callout", () => {
  it("Deve usar o rótulo 'nota' quando o tipo é omitido", () => {
    // Arrange & Act
    render(<Callout>corpo</Callout>);

    // Assert — a lib rotula em inglês ("Note"); o blog é pt-BR.
    expect(screen.getByText("nota")).toBeInTheDocument();
  });

  it("Deve usar o rótulo 'cuidado' quando o tipo é warn", () => {
    // Arrange & Act
    render(<Callout kind="warn">corpo</Callout>);

    // Assert
    expect(screen.getByText("cuidado")).toBeInTheDocument();
  });

  it("Deve usar o rótulo 'insight' quando o tipo é aha", () => {
    // Arrange & Act
    render(<Callout kind="aha">corpo</Callout>);

    // Assert
    expect(screen.getByText("insight")).toBeInTheDocument();
  });

  it("Deve aplicar a classe modificadora do tipo", () => {
    // Arrange & Act
    const { container } = render(<Callout kind="warn">corpo</Callout>);

    // Assert
    expect(container.querySelector(".sv-callout--warn")).not.toBeNull();
  });

  it("Deve renderizar o conteúdo passado", () => {
    // Arrange & Act
    render(<Callout>um aviso importante</Callout>);

    // Assert
    expect(screen.getByText("um aviso importante")).toBeInTheDocument();
  });
});
