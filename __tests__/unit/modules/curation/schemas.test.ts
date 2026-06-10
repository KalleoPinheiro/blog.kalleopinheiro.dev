import { describe, expect, it } from "vitest";
import { draftSchema } from "@/modules/curation/domain/draft.schema";
import { proposalSchema } from "@/modules/curation/domain/proposal.schema";
import { pushSubscriptionSchema } from "@/modules/curation/domain/push-subscription.schema";
import { rawItemSchema } from "@/modules/curation/domain/raw-item.schema";

const ISO = "2026-06-07T10:00:00.000Z";
const UUID = "3f0b8c9a-1d2e-4f5a-9b6c-7d8e9f0a1b2c";

describe("Dado o rawItemSchema", () => {
  const valid = {
    id: UUID,
    sourceType: "rss",
    sourceUrl: "https://example.com/post",
    title: "Título",
    summary: null,
    publishedAt: null,
    tags: ["react"],
    status: "new",
    createdAt: ISO,
    updatedAt: ISO,
  };

  it("Deve aceitar um item válido", () => {
    expect(rawItemSchema.safeParse(valid).success).toBe(true);
  });

  it("Deve rejeitar sourceUrl inválida", () => {
    expect(
      rawItemSchema.safeParse({ ...valid, sourceUrl: "not-a-url" }).success,
    ).toBe(false);
  });

  it("Deve rejeitar status fora do conjunto", () => {
    expect(rawItemSchema.safeParse({ ...valid, status: "done" }).success).toBe(
      false,
    );
  });
});

describe("Dado o proposalSchema", () => {
  const valid = {
    id: UUID,
    rawItemId: null,
    title: "Título",
    angle: "Ângulo",
    targetAudience: "Devs",
    outline: ["Intro", "Corpo"],
    status: "pending",
    revisionNotes: null,
    reviewedAt: null,
    createdAt: ISO,
    updatedAt: ISO,
  };

  it("Deve aceitar uma proposta válida", () => {
    expect(proposalSchema.safeParse(valid).success).toBe(true);
  });

  it("Deve exigir outline com pelo menos 2 itens", () => {
    expect(
      proposalSchema.safeParse({ ...valid, outline: ["Só um"] }).success,
    ).toBe(false);
  });

  it("Deve exigir revisionNotes quando status é revision_requested", () => {
    expect(
      proposalSchema.safeParse({
        ...valid,
        status: "revision_requested",
        revisionNotes: null,
      }).success,
    ).toBe(false);
    expect(
      proposalSchema.safeParse({
        ...valid,
        status: "revision_requested",
        revisionNotes: "Ajuste o título",
      }).success,
    ).toBe(true);
  });
});

describe("Dado o draftSchema", () => {
  const valid = {
    id: UUID,
    proposalId: UUID,
    title: "Título",
    slug: "meu-rascunho",
    content: "# corpo",
    excerpt: "resumo",
    tags: ["ts"],
    category: "dev",
    coverImagePrompt: null,
    coverImageUrl: null,
    status: "pending",
    editNotes: null,
    approvedAt: null,
    publishedPostId: null,
    createdAt: ISO,
    updatedAt: ISO,
  };

  it("Deve aceitar um rascunho válido", () => {
    expect(draftSchema.safeParse(valid).success).toBe(true);
  });

  it("Deve rejeitar slug fora do padrão kebab-case", () => {
    expect(draftSchema.safeParse({ ...valid, slug: "Não Kebab" }).success).toBe(
      false,
    );
  });

  it("Deve exigir editNotes quando status é edit_requested", () => {
    expect(
      draftSchema.safeParse({ ...valid, status: "edit_requested" }).success,
    ).toBe(false);
  });

  it("Deve aceitar status edit_requested quando editNotes está presente", () => {
    expect(
      draftSchema.safeParse({
        ...valid,
        status: "edit_requested",
        editNotes: "Revise a introdução",
      }).success,
    ).toBe(true);
  });

  it("Deve rejeitar publishedPostId definido sem status published", () => {
    expect(
      draftSchema.safeParse({ ...valid, publishedPostId: UUID }).success,
    ).toBe(false);
  });

  it("Deve aceitar coverImageUrl quando é uma URL válida", () => {
    expect(
      draftSchema.safeParse({
        ...valid,
        coverImageUrl: "https://cdn.example.com/cover.png",
      }).success,
    ).toBe(true);
  });

  it("Deve rejeitar coverImageUrl quando não é uma URL", () => {
    expect(
      draftSchema.safeParse({ ...valid, coverImageUrl: "nope" }).success,
    ).toBe(false);
  });

  it("Deve aceitar publishedPostId quando status é published", () => {
    expect(
      draftSchema.safeParse({
        ...valid,
        status: "published",
        publishedPostId: UUID,
      }).success,
    ).toBe(true);
  });
});

describe("Dado o pushSubscriptionSchema", () => {
  const valid = {
    id: UUID,
    userId: UUID,
    endpoint: "https://push.example.com/abc",
    p256dh: "key",
    auth: "secret",
    userAgent: null,
    createdAt: ISO,
    updatedAt: ISO,
  };

  it("Deve aceitar uma inscrição válida", () => {
    expect(pushSubscriptionSchema.safeParse(valid).success).toBe(true);
  });

  it("Deve rejeitar endpoint inválido", () => {
    expect(
      pushSubscriptionSchema.safeParse({ ...valid, endpoint: "x" }).success,
    ).toBe(false);
  });

  it("Deve rejeitar p256dh que não é base64url (ex.: com padding '=')", () => {
    expect(
      pushSubscriptionSchema.safeParse({ ...valid, p256dh: "QQ==" }).success,
    ).toBe(false);
  });
});
