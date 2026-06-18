import { describe, expect, it } from "vitest";
import { notificationActionSchema } from "@/modules/curation/domain/notification-action.schema";

const UUID = "11111111-1111-4111-8111-111111111111";

describe("Dado o notificationActionSchema", () => {
  it("Deve aceitar uma ação válida quando kind, id e action são corretos", () => {
    // Arrange
    const input = { kind: "proposal", id: UUID, action: "approve" };

    // Act
    const parsed = notificationActionSchema.safeParse(input);

    // Assert
    expect(parsed.success).toBe(true);
  });

  it("Deve rejeitar quando o id não é um uuid", () => {
    // Arrange
    const input = { kind: "draft", id: "not-a-uuid", action: "approve" };

    // Act
    const parsed = notificationActionSchema.safeParse(input);

    // Assert
    expect(parsed.success).toBe(false);
  });

  it("Deve rejeitar quando kind é desconhecido", () => {
    // Arrange
    const input = { kind: "rawItem", id: UUID, action: "approve" };

    // Act
    const parsed = notificationActionSchema.safeParse(input);

    // Assert
    expect(parsed.success).toBe(false);
  });

  it("Deve rejeitar quando action não é approve nem reject", () => {
    // Arrange
    const input = { kind: "proposal", id: UUID, action: "publish" };

    // Act
    const parsed = notificationActionSchema.safeParse(input);

    // Assert
    expect(parsed.success).toBe(false);
  });
});
