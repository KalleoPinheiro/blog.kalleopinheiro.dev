import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/modules/curation/actions/curation.actions", () => ({
  retryPublishSideEffectsAction: vi.fn(),
}));

import { RetrySideEffectsAction } from "@/components/admin/RetrySideEffectsAction";
import { retryPublishSideEffectsAction } from "@/modules/curation/actions/curation.actions";

const POST_ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Dado o RetrySideEffectsAction", () => {
  it("Deve reexecutar e atualizar a rota quando clica em retry side-effects", async () => {
    // Arrange
    vi.mocked(retryPublishSideEffectsAction).mockResolvedValue({
      success: true,
    });
    render(<RetrySideEffectsAction postId={POST_ID} />);

    // Act
    await userEvent.click(
      screen.getByRole("button", { name: "retry side-effects" }),
    );

    // Assert
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(retryPublishSideEffectsAction).toHaveBeenCalledWith(POST_ID);
  });

  it("Deve exibir o erro e não atualizar a rota quando a ação falha", async () => {
    // Arrange
    vi.mocked(retryPublishSideEffectsAction).mockResolvedValue({
      success: false,
      error: "Post não encontrado",
    });
    render(<RetrySideEffectsAction postId={POST_ID} />);

    // Act
    await userEvent.click(
      screen.getByRole("button", { name: "retry side-effects" }),
    );

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Post não encontrado",
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});
