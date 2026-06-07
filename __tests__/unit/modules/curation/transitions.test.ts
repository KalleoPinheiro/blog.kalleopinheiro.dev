import { describe, expect, it } from "vitest";
import {
  IllegalTransitionError,
  nextState,
} from "@/modules/curation/domain/transitions";

describe("Dado o state-guard de transições (nextState)", () => {
  describe("RawItem", () => {
    it("Deve mover new->queued no evento queue", () => {
      expect(nextState("rawItem", "new", "queue")).toBe("queued");
    });

    it("Deve mover queued->ideated no evento ideate", () => {
      expect(nextState("rawItem", "queued", "ideate")).toBe("ideated");
    });

    it("Deve permitir descartar a partir de new e de queued", () => {
      expect(nextState("rawItem", "new", "discard")).toBe("discarded");
      expect(nextState("rawItem", "queued", "discard")).toBe("discarded");
    });
  });

  describe("Proposal", () => {
    it("Deve mover pending->approved no evento approve", () => {
      expect(nextState("proposal", "pending", "approve")).toBe("approved");
    });

    it("Deve mover pending->rejected no evento reject", () => {
      expect(nextState("proposal", "pending", "reject")).toBe("rejected");
    });

    it("Deve mover pending->revision_requested no evento request_revision", () => {
      expect(nextState("proposal", "pending", "request_revision")).toBe(
        "revision_requested",
      );
    });

    it("Deve mover revision_requested->pending no evento resubmit", () => {
      expect(nextState("proposal", "revision_requested", "resubmit")).toBe(
        "pending",
      );
    });

    it("Deve mover approved->drafted no evento draft", () => {
      expect(nextState("proposal", "approved", "draft")).toBe("drafted");
    });
  });

  describe("Draft", () => {
    it("Deve mover pending->approved no evento approve", () => {
      expect(nextState("draft", "pending", "approve")).toBe("approved");
    });

    it("Deve mover pending->edit_requested no evento request_edit", () => {
      expect(nextState("draft", "pending", "request_edit")).toBe(
        "edit_requested",
      );
    });

    it("Deve mover edit_requested->pending no evento resubmit", () => {
      expect(nextState("draft", "edit_requested", "resubmit")).toBe("pending");
    });

    it("Deve mover approved->published no evento publish", () => {
      expect(nextState("draft", "approved", "publish")).toBe("published");
    });
  });

  describe("Transições ilegais", () => {
    it("Deve lançar IllegalTransitionError para um evento inválido no estado", () => {
      // @ts-expect-error — 'publish' não é um evento válido de proposal/pending
      expect(() => nextState("proposal", "pending", "publish")).toThrow(
        IllegalTransitionError,
      );
    });

    it("Deve lançar IllegalTransitionError a partir de um estado terminal", () => {
      // @ts-expect-error — 'discarded' é terminal (sem transições de saída)
      expect(() => nextState("rawItem", "discarded", "queue")).toThrow(
        IllegalTransitionError,
      );
    });

    it("Deve incluir entidade, origem e evento na mensagem do erro", () => {
      // @ts-expect-error — combinação ilegal proposital
      const act = () => nextState("draft", "published", "approve");
      expect(act).toThrow(/draft/);
      expect(act).toThrow(/published/);
      expect(act).toThrow(/approve/);
    });
  });
});
