import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/modules/curation/actions/curation.actions", () => ({
  approveDraftAction: vi.fn(),
  requestDraftEditAction: vi.fn(),
}));

import { DraftReviewActions } from "@/components/admin/DraftReviewActions";
import {
  approveDraftAction,
  requestDraftEditAction,
} from "@/modules/curation/actions/curation.actions";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Dado o DraftReviewActions", () => {
  it("Deve aprovar e atualizar a rota quando clica em aprovar", async () => {
    // Arrange
    vi.mocked(approveDraftAction).mockResolvedValue({ success: true });
    render(<DraftReviewActions id={ID} />);

    // Act
    await userEvent.click(screen.getByRole("button", { name: "aprovar" }));

    // Assert
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(approveDraftAction).toHaveBeenCalledWith(ID);
  });

  it("Deve enviar as notas digitadas quando pede edição", async () => {
    // Arrange
    vi.mocked(requestDraftEditAction).mockResolvedValue({ success: true });
    render(<DraftReviewActions id={ID} />);

    // Act
    await userEvent.type(screen.getByLabelText("Notas da edição"), "Revise");
    await userEvent.click(screen.getByRole("button", { name: "pedir edição" }));

    // Assert
    await waitFor(() =>
      expect(requestDraftEditAction).toHaveBeenCalledWith(ID, "Revise"),
    );
  });

  it("Deve exibir o erro quando a ação falha", async () => {
    // Arrange
    vi.mocked(requestDraftEditAction).mockResolvedValue({
      success: false,
      error: "Informe as notas da edição",
    });
    render(<DraftReviewActions id={ID} />);

    // Act
    await userEvent.click(screen.getByRole("button", { name: "pedir edição" }));

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Informe as notas da edição",
    );
  });
});
