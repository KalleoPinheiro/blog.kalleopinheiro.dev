import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CodeBlock } from "@/components/CodeBlock";

describe("Dado o CodeBlock", () => {
  it("Deve usar as classes do design system", () => {
    // Arrange & Act
    const { container } = render(
      <CodeBlock filename="app.ts">const x = 1;</CodeBlock>,
    );

    // Assert
    expect(container.querySelector(".sv-code-block")).not.toBeNull();
    expect(container.querySelector(".sv-code-block__pre")).not.toBeNull();
  });

  it("Deve exibir o nome do arquivo no cabeçalho", () => {
    // Arrange & Act
    render(<CodeBlock filename="page.tsx">const x = 1;</CodeBlock>);

    // Assert
    expect(screen.getByText("page.tsx")).toBeInTheDocument();
  });

  it("Deve numerar as linhas", () => {
    // Arrange & Act
    render(<CodeBlock filename="a.ts">{"linha1\nlinha2\nlinha3"}</CodeBlock>);

    // Assert
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("Deve destacar as linhas pedidas", () => {
    // Arrange & Act
    const { container } = render(
      <CodeBlock filename="a.ts" highlight={[2]}>
        {"um\ndois"}
      </CodeBlock>,
    );

    // Assert — a linha destacada ganha fundo; as demais ficam transparentes.
    const lines = container.querySelectorAll("[data-line]");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toHaveAttribute("data-highlighted", "true");
    expect(lines[0]).not.toHaveAttribute("data-highlighted", "true");
  });

  it("Deve oferecer o botão de copiar", () => {
    // Arrange & Act
    render(<CodeBlock filename="a.ts">const x = 1;</CodeBlock>);

    // Assert — único ponto que ainda hidrata no bloco de código.
    expect(screen.getByRole("button", { name: /copiar/i })).toBeInTheDocument();
  });

  it("Deve juntar filhos que o MDX entrega como lista ou elemento", () => {
    const { container } = render(
      <CodeBlock filename="a.ts">
        {["const ", <span key="x">x</span>, " = 1"]}
      </CodeBlock>,
    );

    expect(container).toHaveTextContent("const x = 1");
  });

  it("Deve renderizar um bloco vazio quando não há código", () => {
    const { container } = render(
      <CodeBlock filename="vazio.ts">{undefined}</CodeBlock>,
    );
    expect(container.querySelectorAll("[data-line]")).toHaveLength(1);
  });

  it("Deve ignorar a quebra de linha final do template literal", () => {
    // Arrange & Act
    const { container } = render(
      <CodeBlock filename="a.ts">{"um\ndois\n"}</CodeBlock>,
    );

    // Assert
    expect(container.querySelectorAll("[data-line]")).toHaveLength(2);
  });
});
