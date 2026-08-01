import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sidebar } from "@/components/Sidebar";

describe("Dado o Sidebar", () => {
  it("Deve usar as classes do design system quando renderizado", () => {
    // Arrange & Act
    const { container } = render(<Sidebar />);

    // Assert
    expect(container.querySelector(".sv-sidebar")).not.toBeNull();
  });

  it("Deve linkar cada tag para sua página em minúsculas quando a tag tem letras maiúsculas", () => {
    // Arrange & Act
    render(<Sidebar />);

    // Assert
    expect(screen.getByRole("link", { name: "Next.js" })).toHaveAttribute(
      "href",
      "/tags/next.js",
    );
    expect(screen.getByRole("link", { name: "React" })).toHaveAttribute(
      "href",
      "/tags/react",
    );
  });

  it("Deve manter o bloco /now e o formulário da newsletter quando renderizado", () => {
    // Arrange & Act
    const { container } = render(<Sidebar />);

    // Assert — nenhum dos dois existe na lib; entram como children.
    expect(screen.getByText("/now")).toBeInTheDocument();
    expect(container.querySelector("form")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Assinar" })).toBeInTheDocument();
  });
});
