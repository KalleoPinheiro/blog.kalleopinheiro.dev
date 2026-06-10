import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/notifications/services/push-client.service", () => ({
  enablePushNotifications: vi.fn(),
}));

import { EnableNotifications } from "@/components/admin/EnableNotifications";
import {
  type EnablePushResult,
  enablePushNotifications,
} from "@/modules/notifications/services/push-client.service";

const enableMock = vi.mocked(enablePushNotifications);

/** A push result whose resolution the test controls (to observe pending state). */
function deferredResult() {
  let resolve!: (value: EnablePushResult) => void;
  const promise = new Promise<EnablePushResult>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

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

  it("Deve avisar quando ocorre um erro", async () => {
    enableMock.mockResolvedValue({ status: "error" });
    render(<EnableNotifications />);

    await userEvent.click(
      screen.getByRole("button", { name: "ativar notificações" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Não foi possível ativar as notificações.",
    );
  });

  it("Deve desabilitar o botão enquanto a inscrição está pendente", async () => {
    // Arrange: a result we resolve manually to hold the pending state open
    const deferred = deferredResult();
    enableMock.mockReturnValue(deferred.promise);
    render(<EnableNotifications />);
    const button = screen.getByRole("button", { name: "ativar notificações" });

    // Act
    await userEvent.click(button);

    // Assert: disabled while pending, re-enabled after resolution
    await waitFor(() => expect(button).toBeDisabled());
    deferred.resolve({ status: "subscribed" });
    await waitFor(() => expect(button).not.toBeDisabled());
  });

  it("Deve limpar a mensagem anterior ao clicar novamente", async () => {
    // Arrange: first click shows a message
    enableMock.mockResolvedValue({ status: "denied" });
    render(<EnableNotifications />);
    const button = screen.getByRole("button", { name: "ativar notificações" });
    await userEvent.click(button);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Permissão de notificações negada.",
    );

    // Act: second click clears the message before the next result resolves
    const deferred = deferredResult();
    enableMock.mockReturnValue(deferred.promise);
    await userEvent.click(button);

    // Assert: the prior message is gone while pending
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    deferred.resolve({ status: "subscribed" });
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Notificações ativadas neste dispositivo.",
      ),
    );
  });
});
