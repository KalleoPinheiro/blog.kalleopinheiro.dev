import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeaturedCard } from "@/components/FeaturedCard";
import { makePost } from "./fixtures";

describe("Dado o FeaturedCard", () => {
  it("Deve linkar para o post pelo slug", () => {
    // Arrange & Act
    render(<FeaturedCard post={makePost({ slug: "cache-invalidation" })} />);

    // Assert
    expect(
      screen.getByRole("link", { name: /modelo mental/i }),
    ).toHaveAttribute("href", "/posts/cache-invalidation");
  });

  it("Deve usar as classes do design system", () => {
    // Arrange & Act
    const { container } = render(<FeaturedCard post={makePost()} />);

    // Assert
    expect(container.querySelector(".sv-featured-card")).not.toBeNull();
    expect(container.querySelector(".sv-featured-card__title")).not.toBeNull();
  });

  it("Deve renderizar a arte decorativa no slot visual", () => {
    // Arrange & Act
    const { container } = render(<FeaturedCard post={makePost()} />);

    // Assert
    const visual = container.querySelector(".sv-featured-card__visual");
    expect(visual).not.toBeNull();
    expect(visual?.querySelector("svg")).not.toBeNull();
  });

  it("Deve exibir o selo de destaque", () => {
    // Arrange & Act
    render(<FeaturedCard post={makePost()} />);

    // Assert
    expect(screen.getByText(/Em destaque/)).toBeInTheDocument();
  });
});
