import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "@/components/Logo";

describe("Logo Component", () => {
  it("renders logo with branding text", () => {
    // Arrange
    render(<Logo />);

    // Act & Assert
    expect(screen.getByText(/blog/i)).toBeInTheDocument();
    expect(screen.getByText(/kalleopinheiro/i)).toBeInTheDocument();
  });

  it("renders as a link to homepage", () => {
    // Arrange
    render(<Logo />);

    // Act & Assert
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/");
  });

  it("renders logo initials", () => {
    // Arrange
    render(<Logo />);

    // Act & Assert
    expect(screen.getByText("k.")).toBeInTheDocument();
  });
});
