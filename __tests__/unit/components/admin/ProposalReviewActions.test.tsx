import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/modules/curation/actions/curation.actions", () => ({
  approveProposalAction: vi.fn(),
  rejectProposalAction: vi.fn(),
  requestProposalRevisionAction: vi.fn(),
}));

import { ProposalReviewActions } from "@/components/admin/ProposalReviewActions";
import {
  approveProposalAction,
  rejectProposalAction,
  requestProposalRevisionAction,
} from "@/modules/curation/actions/curation.actions";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Dado o ProposalReviewActions", () => {
  it("Deve aprovar e atualizar a rota quando clica em aprovar", async () => {
    // Arrange
    vi.mocked(approveProposalAction).mockResolvedValue({ success: true });
    render(<ProposalReviewActions id={ID} />);

    // Act
    await userEvent.click(screen.getByRole("button", { name: "aprovar" }));

    // Assert
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(approveProposalAction).toHaveBeenCalledWith(ID);
  });

  it("Deve enviar as notas digitadas quando pede revisão", async () => {
    // Arrange
    vi.mocked(requestProposalRevisionAction).mockResolvedValue({
      success: true,
    });
    render(<ProposalReviewActions id={ID} />);

    // Act
    await userEvent.type(screen.getByLabelText("Notas da revisão"), "Ajuste");
    await userEvent.click(
      screen.getByRole("button", { name: "pedir revisão" }),
    );

    // Assert
    await waitFor(() =>
      expect(requestProposalRevisionAction).toHaveBeenCalledWith(ID, "Ajuste"),
    );
  });

  it("Deve exibir o erro e não atualizar a rota quando a ação falha", async () => {
    // Arrange
    vi.mocked(rejectProposalAction).mockResolvedValue({
      success: false,
      error: "Conflito: o item não está no estado esperado",
    });
    render(<ProposalReviewActions id={ID} />);

    // Act
    await userEvent.click(screen.getByRole("button", { name: "rejeitar" }));

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Conflito");
    expect(refresh).not.toHaveBeenCalled();
  });
});
