import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Footer } from "@/components/Footer";

describe("Dado o Footer", () => {
  it("Deve exibir a assinatura do autor", () => {
    // Arrange & Act
    render(<Footer />);

    // Assert
    expect(screen.getByText("kalleo pinheiro")).toBeInTheDocument();
    expect(
      screen.getByText("Engenharia · IA · Sistemas — Uberlândia, BR"),
    ).toBeInTheDocument();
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

  it("Deve linkar GitHub e LinkedIn reais, sem um X placeholder", () => {
    // Arrange & Act
    render(<Footer />);

    // Assert
    expect(screen.getByRole("link", { name: "GITHUB" })).toHaveAttribute(
      "href",
      "https://github.com/KalleoPinheiro",
    );
    expect(screen.getByRole("link", { name: "LINKEDIN" })).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/kalleopinheiro/",
    );
    expect(screen.queryByRole("link", { name: /twitter/i })).toBeNull();
  });
});
