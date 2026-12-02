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

  it("Deve apontar RSS e LinkedIn, sem formulário de e-mail, quando renderizado", () => {
    // Arrange & Act
    const { container } = render(<Sidebar />);

    // Assert — a sidebar não inscreve ninguém; o RSS e o LinkedIn são o caminho real.
    expect(screen.getByText("/now")).toBeInTheDocument();
    expect(container.querySelector("form")).toBeNull();
    expect(screen.queryByRole("button", { name: "Assinar" })).toBeNull();
    expect(screen.getByRole("link", { name: "RSS" })).toHaveAttribute(
      "href",
      "/rss.xml",
    );
    expect(screen.getByRole("link", { name: "LinkedIn" })).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/kalleopinheiro/",
    );
  });
});
