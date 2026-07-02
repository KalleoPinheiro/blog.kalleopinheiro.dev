import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/modules/curation/actions/curation.actions", () => ({
  discardRawItemAction: vi.fn(),
}));

import { RawItemReviewActions } from "@/components/admin/RawItemReviewActions";
import { discardRawItemAction } from "@/modules/curation/actions/curation.actions";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Dado o RawItemReviewActions", () => {
  it("Deve descartar e atualizar a rota quando clica em descartar", async () => {
    // Arrange
    vi.mocked(discardRawItemAction).mockResolvedValue({ success: true });
    render(<RawItemReviewActions id={ID} />);

    // Act
    await userEvent.click(screen.getByRole("button", { name: "descartar" }));

    // Assert
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(discardRawItemAction).toHaveBeenCalledWith(ID);
  });

  it("Deve exibir o erro e não atualizar a rota quando a ação falha", async () => {
    // Arrange
    vi.mocked(discardRawItemAction).mockResolvedValue({
      success: false,
      error: "Conflito: o item não está no estado esperado",
    });
    render(<RawItemReviewActions id={ID} />);

    // Act
    await userEvent.click(screen.getByRole("button", { name: "descartar" }));

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent("Conflito");
    expect(refresh).not.toHaveBeenCalled();
  });
});
