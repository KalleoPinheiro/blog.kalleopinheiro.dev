import { describe, expect, it } from "vitest";
import {
  notifyDraftPublished,
  notifyNewSubmission,
} from "@/modules/notifications/services/notify";

describe("Dado o notifyNewSubmission (stub G6)", () => {
  it("Deve resolver sem lançar (best-effort)", async () => {
    // Act + Assert
    await expect(
      notifyNewSubmission({ kind: "proposal", id: "abc", title: "Título" }),
    ).resolves.toBeUndefined();
  });
});

describe("Dado o notifyDraftPublished (stub cover-image + LinkedIn)", () => {
  it("Deve resolver sem lançar (best-effort)", async () => {
    await expect(
      notifyDraftPublished({
        postId: "11111111-1111-4111-8111-111111111111",
        title: "Título",
        slug: "titulo",
      }),
    ).resolves.toBeUndefined();
  });
});
