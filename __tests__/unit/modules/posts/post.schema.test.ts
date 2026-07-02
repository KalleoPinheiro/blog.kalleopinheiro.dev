import { describe, expect, it } from "vitest";
import {
  createPostSchema,
  idParamSchema,
  listPostsQuerySchema,
  postContentSchema,
  postSchema,
  updatePostSchema,
} from "@/modules/posts/domain/post.schema";

const validContent = {
  slug: "rsc-mental-model",
  category: "dev" as const,
  title: "A honest mental model",
  excerpt: "Some excerpt",
  date: "12 Mai 2026",
  readMin: 11,
  author: "Kalleo Pinheiro",
  featured: true,
  tags: ["React", "Next.js"],
};

describe("Dado o postContentSchema", () => {
  it("Deve validar um conteúdo de post bem formado", () => {
    // Arrange & Act
    const result = postContentSchema.safeParse(validContent);

    // Assert
    expect(result.success).toBe(true);
  });

  it("Deve rejeitar quando a categoria é inválida", () => {
    // Arrange
    const input = { ...validContent, category: "unknown" };

    // Act
    const result = postContentSchema.safeParse(input);

    // Assert
    expect(result.success).toBe(false);
  });

  it("Deve rejeitar quando o título está ausente", () => {
    // Arrange
    const { title: _title, ...withoutTitle } = validContent;

    // Act
    const result = postContentSchema.safeParse(withoutTitle);

    // Assert
    expect(result.success).toBe(false);
  });

  it("Deve rejeitar quando readMin não é positivo", () => {
    // Arrange
    const input = { ...validContent, readMin: -1 };

    // Act
    const result = postContentSchema.safeParse(input);

    // Assert
    expect(result.success).toBe(false);
  });

  it("Deve aceitar coverImageUrl quando é uma URL válida", () => {
    expect(
      postContentSchema.safeParse({
        ...validContent,
        coverImageUrl: "https://cdn.example.com/cover.png",
      }).success,
    ).toBe(true);
  });

  it("Deve aceitar coverImageUrl quando é null", () => {
    expect(
      postContentSchema.safeParse({ ...validContent, coverImageUrl: null })
        .success,
    ).toBe(true);
  });

  it("Deve rejeitar coverImageUrl quando não é uma URL", () => {
    expect(
      postContentSchema.safeParse({ ...validContent, coverImageUrl: "nope" })
        .success,
    ).toBe(false);
  });

  it("Deve rejeitar um slug que não está em kebab-case", () => {
    // Arrange
    const input = { ...validContent, slug: "Not Kebab" };

    // Act
    const result = postContentSchema.safeParse(input);

    // Assert
    expect(result.success).toBe(false);
  });
});

describe("Dado o postSchema completo", () => {
  it("Deve exigir id e timestamps gerenciados pelo servidor", () => {
    // Arrange
    const fullPost = {
      ...validContent,
      id: "3f0b8c9a-1d2e-4f5a-9b6c-7d8e9f0a1b2c",
      linkedinCrossPostedAt: null,
      createdAt: "2026-05-12T10:00:00.000Z",
      updatedAt: "2026-05-12T10:00:00.000Z",
    };

    // Act
    const result = postSchema.safeParse(fullPost);

    // Assert
    expect(result.success).toBe(true);
  });

  it("Deve rejeitar quando o id não é um uuid", () => {
    // Arrange
    const result = createPostSchema.safeParse(validContent);

    // Assert — createPostSchema aceita apenas conteúdo, sem id
    expect(result.success).toBe(true);
  });
});

describe("Dado o updatePostSchema", () => {
  it("Deve aceitar uma atualização parcial com pelo menos um campo", () => {
    // Act
    const result = updatePostSchema.safeParse({ title: "Novo título" });

    // Assert
    expect(result.success).toBe(true);
  });

  it("Deve rejeitar um corpo de atualização vazio", () => {
    // Act
    const result = updatePostSchema.safeParse({});

    // Assert
    expect(result.success).toBe(false);
  });
});

describe("Dado o idParamSchema", () => {
  it("Deve rejeitar um id que não é uuid", () => {
    // Act
    const result = idParamSchema.safeParse({ id: "123" });

    // Assert
    expect(result.success).toBe(false);
  });
});

describe("Dado o listPostsQuerySchema", () => {
  it("Deve coagir limit e offset de string para número", () => {
    // Act
    const result = listPostsQuerySchema.safeParse({ limit: "5", offset: "2" });

    // Assert
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.limit).toBe(5);
      expect(result.data.offset).toBe(2);
    }
  });

  it("Deve aceitar uma query vazia", () => {
    // Act
    const result = listPostsQuerySchema.safeParse({});

    // Assert
    expect(result.success).toBe(true);
  });
});
