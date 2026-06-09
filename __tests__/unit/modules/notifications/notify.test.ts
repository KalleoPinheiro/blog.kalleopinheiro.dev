import { describe, expect, it } from "vitest";
import { notifyNewSubmission } from "@/modules/notifications/services/notify";

describe("Dado o notifyNewSubmission (stub G6)", () => {
  it("Deve resolver sem lançar (best-effort)", async () => {
    // Act + Assert
    await expect(
      notifyNewSubmission({ kind: "proposal", id: "abc", title: "Título" }),
    ).resolves.toBeUndefined();
  });
});
