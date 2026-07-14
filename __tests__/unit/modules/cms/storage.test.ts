// @vitest-environment node
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DiskFileStorage,
  dedupeFilename,
  getFileStorage,
  InMemoryFileStorage,
  sanitizeFilename,
} from "@/modules/cms/services/storage";

let root: string;

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "cms-storage-"));
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("Dado o storage de uploads em disco", () => {
  it("Deve gravar e remover arquivos sob o diretório raiz", async () => {
    const storage = new DiskFileStorage(root);
    await storage.save("media", "foto.png", new Uint8Array([1, 2, 3]));
    const written = await readFile(path.join(root, "media", "foto.png"));
    expect([...written]).toEqual([1, 2, 3]);

    await storage.remove("media", "foto.png");
    await expect(
      readFile(path.join(root, "media", "foto.png")),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("Deve ignorar remoção de arquivo inexistente (ENOENT)", async () => {
    const storage = new DiskFileStorage(root);
    await expect(
      storage.remove("media", "nao-existe.png"),
    ).resolves.toBeUndefined();
  });

  it("Deve bloquear path traversal para fora do diretório público", async () => {
    const storage = new DiskFileStorage(root);
    await expect(
      storage.save("..", "fora.txt", new Uint8Array([1])),
    ).rejects.toThrow("fora do diretório público");
  });
});

describe("Dado o storage in-memory e a fábrica por modo", () => {
  it("Deve guardar e remover buffers por chave dir/arquivo", async () => {
    const storage = new InMemoryFileStorage();
    await storage.save("media", "a.png", new Uint8Array([9]));
    expect(storage.files.has("media/a.png")).toBe(true);
    await storage.remove("media", "a.png");
    expect(storage.files.size).toBe(0);
  });

  it("Deve retornar o singleton in-memory em modo de teste", () => {
    const first = getFileStorage();
    expect(first).toBeInstanceOf(InMemoryFileStorage);
    expect(getFileStorage()).toBe(first);
  });
});

describe("Dado o saneamento de nomes de arquivo", () => {
  it("Deve normalizar espaços, remover caracteres perigosos e traversal", () => {
    expect(sanitizeFilename("Minha Foto Linda.png")).toBe(
      "Minha-Foto-Linda.png",
    );
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename(".hidden")).toBe("hidden");
    expect(sanitizeFilename("héllo!?.png")).toBe("hllo.png");
    expect(sanitizeFilename("///")).toBe("arquivo");
  });

  it("Deve deduplicar preservando a extensão", () => {
    const deduped = dedupeFilename("foto.png");
    expect(deduped).toMatch(/^foto-[0-9a-f-]{8}\.png$/);
    expect(dedupeFilename("sem-extensao")).toMatch(
      /^sem-extensao-[0-9a-f-]{8}$/,
    );
  });
});
