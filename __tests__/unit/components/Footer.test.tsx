import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Footer } from "@/components/Footer";

describe("Dado o Footer", () => {
  it("Deve exibir a assinatura do autor", () => {
    // Arrange & Act
    render(<Footer />);

    // Assert
    expect(screen.getByText("kalleo pinheiro")).toBeInTheDocument();
  });

  it("Deve linkar para o feed RSS", () => {
    // Arrange & Act
    render(<Footer />);

    // Assert
    expect(screen.getByRole("link", { name: "RSS" })).toHaveAttribute(
      "href",
      "/rss.xml",
    );
  });

  it("Deve usar as classes do design system", () => {
    // Arrange & Act
    const { container } = render(<Footer />);

    // Assert
    expect(container.querySelector(".sv-footer")).not.toBeNull();
    expect(container.querySelector(".sv-footer__links")).not.toBeNull();
  });

  it("Deve exibir os links sociais", () => {
    // Arrange & Act
    render(<Footer />);

    // Assert
    for (const label of ["GITHUB", "X / TWITTER", "LINKEDIN"]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
  });
});
