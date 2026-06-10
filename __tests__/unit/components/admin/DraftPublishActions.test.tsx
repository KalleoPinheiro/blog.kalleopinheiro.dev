import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/modules/curation/actions/curation.actions", () => ({
  publishDraftAction: vi.fn(),
}));

import { DraftPublishActions } from "@/components/admin/DraftPublishActions";
import { publishDraftAction } from "@/modules/curation/actions/curation.actions";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Dado o DraftPublishActions", () => {
  it("Deve publicar e atualizar a rota quando clica em publicar", async () => {
    // Arrange
    vi.mocked(publishDraftAction).mockResolvedValue({ success: true });
    render(<DraftPublishActions id={ID} />);

    // Act
    await userEvent.click(screen.getByRole("button", { name: "publicar" }));

    // Assert
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(publishDraftAction).toHaveBeenCalledWith(ID);
  });

  it("Deve exibir o erro quando a publicação falha", async () => {
    // Arrange
    vi.mocked(publishDraftAction).mockResolvedValue({
      success: false,
      error: "O slug já está em uso por outro post",
    });
    render(<DraftPublishActions id={ID} />);

    // Act
    await userEvent.click(screen.getByRole("button", { name: "publicar" }));

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O slug já está em uso por outro post",
    );
  });
});
