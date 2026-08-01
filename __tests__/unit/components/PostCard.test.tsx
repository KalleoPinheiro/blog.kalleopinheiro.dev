import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PostCard } from "@/components/PostCard";
import { makePost } from "./fixtures";

describe("Dado o PostCard", () => {
  it("Deve linkar para o post pelo slug quando o post é renderizado", () => {
    // Arrange & Act
    render(<PostCard post={makePost({ slug: "narrowing" })} />);

    // Assert — o href é o que garante que o next/link não se perdeu na
    // migração para as recipes da lib.
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/posts/narrowing",
    );
  });

  it("Deve exibir título, resumo e metadados quando o post tem esses campos", () => {
    // Arrange
    const post = makePost({ title: "Título", excerpt: "Resumo", readMin: 7 });

    // Act
    render(<PostCard post={post} />);

    // Assert
    expect(screen.getByRole("link", { name: "Título" })).toBeInTheDocument();
    expect(screen.getByText("Resumo")).toBeInTheDocument();
    expect(screen.getByText(post.date)).toBeInTheDocument();
    expect(screen.getByText(/7 min/)).toBeInTheDocument();
  });

  it("Deve usar as classes do design system quando renderizado", () => {
    // Arrange & Act
    const { container } = render(<PostCard post={makePost()} />);

    // Assert
    expect(container.querySelector(".sv-post-card")).not.toBeNull();
    expect(container.querySelector(".sv-post-card__title")).not.toBeNull();
  });

  it("Deve exibir a categoria do post quando a categoria existe no mapa", () => {
    // Arrange & Act
    render(<PostCard post={makePost({ category: "arch" })} />);

    // Assert
    expect(screen.getByText("Arquitetura")).toBeInTheDocument();
  });
});
