import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/notifications/services/push-client.service", () => ({
  enablePushNotifications: vi.fn(),
}));

import { EnableNotifications } from "@/components/admin/EnableNotifications";
import { enablePushNotifications } from "@/modules/notifications/services/push-client.service";

const enableMock = vi.mocked(enablePushNotifications);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Dado o EnableNotifications", () => {
  it("Deve confirmar quando a inscrição é bem-sucedida", async () => {
    // Arrange
    enableMock.mockResolvedValue({ status: "subscribed" });
    render(<EnableNotifications />);

    // Act
    await userEvent.click(
      screen.getByRole("button", { name: "ativar notificações" }),
    );

    // Assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Notificações ativadas neste dispositivo.",
      ),
    );
    expect(enableMock).toHaveBeenCalledOnce();
  });

  it("Deve avisar quando a permissão é negada", async () => {
    enableMock.mockResolvedValue({ status: "denied" });
    render(<EnableNotifications />);

    await userEvent.click(
      screen.getByRole("button", { name: "ativar notificações" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Permissão de notificações negada.",
    );
  });

  it("Deve avisar quando o navegador não é suportado", async () => {
    enableMock.mockResolvedValue({ status: "unsupported" });
    render(<EnableNotifications />);

    await userEvent.click(
      screen.getByRole("button", { name: "ativar notificações" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Este navegador não suporta notificações push.",
    );
  });
});
