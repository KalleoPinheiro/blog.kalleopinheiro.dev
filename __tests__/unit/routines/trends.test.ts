import { describe, expect, it } from "vitest";
import type { RawItem } from "../../../routines/lib/routines-client";
import { selectTrending } from "../../../routines/lib/trends";

const NOW = Date.parse("2026-06-14T00:00:00.000Z");

function rawItem(overrides: Partial<RawItem> & { id: string }): RawItem {
  return {
    sourceType: "rss",
    sourceUrl: `https://example.com/${overrides.id}`,
    title: `Item ${overrides.id}`,
    summary: null,
    publishedAt: null,
    tags: [],
    status: "queued",
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("Dada a seleção por tendência", () => {
  it("Deve priorizar o tema recorrente sobre um item isolado", () => {
    // Arrange: "ia" recurs across three items; "css" appears once.
    const items = [
      rawItem({ id: "css", tags: ["css"] }),
      rawItem({ id: "ia-1", tags: ["ia"] }),
      rawItem({ id: "ia-2", tags: ["ia"] }),
      rawItem({ id: "ia-3", tags: ["ia"] }),
    ];

    // Act: take the top 2 trends.
    const top = selectTrending(items, 2, NOW);

    // Assert: both winners carry the recurring "ia" topic; "css" is excluded.
    expect(top.map((i) => i.id)).not.toContain("css");
    expect(top.every((i) => i.tags.includes("ia"))).toBe(true);
    expect(top).toHaveLength(2);
  });

  it("Deve usar recência como sinal entre temas de mesma frequência", () => {
    // Arrange: same tag (equal trend weight), different ages.
    const items = [
      rawItem({
        id: "old",
        tags: ["go"],
        publishedAt: "2026-06-01T00:00:00.000Z", // ~13 days old
      }),
      rawItem({
        id: "fresh",
        tags: ["go"],
        publishedAt: "2026-06-14T00:00:00.000Z", // now
      }),
    ];

    // Act
    const top = selectTrending(items, 1, NOW);

    // Assert: the fresher item wins the tie on recency.
    expect(top[0].id).toBe("fresh");
  });

  it("Deve respeitar o limite", () => {
    // Arrange
    const items = Array.from({ length: 5 }, (_, i) =>
      rawItem({ id: `n-${i}`, tags: ["t"] }),
    );

    // Act & Assert
    expect(selectTrending(items, 3, NOW)).toHaveLength(3);
  });

  it("Deve ser determinístico quando os scores empatam", () => {
    // Arrange: no tags, no publishedAt → all score 0; order by createdAt desc.
    const items = [
      rawItem({ id: "a", createdAt: "2026-06-01T00:00:00.000Z" }),
      rawItem({ id: "b", createdAt: "2026-06-03T00:00:00.000Z" }),
      rawItem({ id: "c", createdAt: "2026-06-02T00:00:00.000Z" }),
    ];

    // Act
    const top = selectTrending(items, 3, NOW);

    // Assert: newest createdAt first, stable.
    expect(top.map((i) => i.id)).toEqual(["b", "c", "a"]);
  });

  it("Deve retornar lista vazia quando não há itens", () => {
    // Arrange / Act / Assert
    expect(selectTrending([], 5, NOW)).toEqual([]);
  });
});
