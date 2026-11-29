import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SearchDialog } from "@/components/SearchDialog";
import type { SearchDocument } from "@/lib/search/documents";

const documents: SearchDocument[] = [
  {
    slug: "configuracao-de-cache",
    title: "Configuração de cache",
    href: "/posts/configuracao-de-cache",
    summary: "Um resumo sobre configuração de cache.",
    tags: ["React"],
    body: "O corpo também fala de cache.",
  },
  {
    slug: "outro-cache",
    title: "Outro cache",
    href: "/posts/outro-cache",
    summary: "Mais um texto de cache.",
    tags: ["Next.js"],
    body: "Nada de acento.",
  },
];

describe("Dado o diálogo de busca", () => {
  it("Deve destacar o resultado e mostrar o estado vazio", async () => {
    const user = userEvent.setup();
    render(<SearchDialog documents={documents} />);

    await user.click(screen.getByRole("button", { name: /buscar posts/i }));
    const input = screen.getByRole("textbox", { name: "Buscar posts" });
    await user.type(input, "configuracao");

    const link = await waitFor(() => {
      const found = within(screen.getByRole("dialog"))
        .getAllByRole("link")
        .find(
          (item) =>
            item.getAttribute("href") === "/posts/configuracao-de-cache",
        );
      expect(found).toBeTruthy();
      return found as HTMLElement;
    });
    expect(link.querySelector("mark")?.textContent).toBe("Configuração");

    await user.clear(input);
    await user.type(input, "zzzzinexistente");
    expect(await screen.findByText("Nenhum post encontrado.")).toBeVisible();
  });

  it("Deve mover o foco com as setas e fechar ao seguir o link", async () => {
    const user = userEvent.setup();
    render(<SearchDialog documents={documents} />);
    await user.click(screen.getByRole("button", { name: /buscar posts/i }));
    const input = screen.getByRole("textbox", { name: "Buscar posts" });
    await user.type(input, "cache");
    await waitFor(() =>
      expect(
        within(screen.getByRole("dialog")).getAllByRole("link"),
      ).toHaveLength(2),
    );

    await user.keyboard("{ArrowDown}");
    const [first, second] = screen.getAllByRole("link");
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(second).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(input).toHaveFocus();

    await user.keyboard("{ArrowDown}");
    await user.click(second as HTMLElement);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("Deve abrir com Ctrl+K e ignorar a barra enquanto se digita", async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="outro campo" />
        <SearchDialog documents={documents} />
      </>,
    );
    await user.click(screen.getByRole("textbox", { name: "outro campo" }));
    await user.keyboard("/");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("Deve carregar o índice pela rede e tratar falha como vazio", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => documents,
      }),
    );
    const { unmount } = render(<SearchDialog />);
    await user.click(screen.getByRole("button", { name: /buscar posts/i }));
    await user.type(
      screen.getByRole("textbox", { name: "Buscar posts" }),
      "cache",
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole("dialog")).getAllByRole("link").length,
      ).toBeGreaterThan(0),
    );
    unmount();

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    render(<SearchDialog />);
    await user.click(screen.getByRole("button", { name: /buscar posts/i }));
    await user.type(
      screen.getByRole("textbox", { name: "Buscar posts" }),
      "cache",
    );
    expect(await screen.findByText("Nenhum post encontrado.")).toBeVisible();
    vi.unstubAllGlobals();
  });
});
