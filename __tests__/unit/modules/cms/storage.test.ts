// @vitest-environment node
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  DiskFileStorage,
  dedupeFilename,
  getFileStorage,
  SupabaseFileStorage,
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

  it("Deve montar a URL pública relativa a public/", () => {
    expect(new DiskFileStorage(root).publicUrl("media", "a.png")).toBe(
      "/media/a.png",
    );
  });
});

describe("Dado o storage Supabase (produção)", () => {
  const options = {
    baseUrl: "https://proj.supabase.co",
    serviceRoleKey: "service-key",
    bucket: "cms",
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Deve fazer upload via POST autenticado com upsert", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const storage = new SupabaseFileStorage(options);
    await storage.save("media", "a.png", new Uint8Array([7]));

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://proj.supabase.co/storage/v1/object/cms/media/a.png",
    );
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer service-key");
    expect(headers["x-upsert"]).toBe("true");
  });

  it("Deve lançar erro com status e corpo quando o upload falha", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bucket não existe", { status: 400 })),
    );
    const storage = new SupabaseFileStorage(options);
    await expect(
      storage.save("media", "a.png", new Uint8Array([7])),
    ).rejects.toThrow("Falha ao gravar no Supabase Storage (400)");
  });

  it("Deve remover via DELETE tolerando 404 e propagando outros erros", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response("boom", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    const storage = new SupabaseFileStorage(options);
    await expect(storage.remove("media", "a.png")).resolves.toBeUndefined();
    await expect(storage.remove("media", "a.png")).resolves.toBeUndefined();
    await expect(storage.remove("media", "a.png")).rejects.toThrow(
      "Falha ao remover do Supabase Storage (500)",
    );
  });

  it("Deve montar a URL pública do bucket", () => {
    expect(new SupabaseFileStorage(options).publicUrl("media", "a.png")).toBe(
      "https://proj.supabase.co/storage/v1/object/public/cms/media/a.png",
    );
  });
});

describe("Dada a seleção de storage por ambiente", () => {
  const STORAGE_KEY = Symbol.for("blog.cmsFileStorage");

  function resetSingleton(): void {
    delete (globalThis as { [STORAGE_KEY]?: unknown })[STORAGE_KEY];
  }

  afterEach(() => {
    resetSingleton();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.CMS_STORAGE_BUCKET;
  });

  it("Deve usar disco por padrão e Supabase quando as três envs existem", () => {
    resetSingleton();
    expect(getFileStorage()).toBeInstanceOf(DiskFileStorage);

    resetSingleton();
    process.env.SUPABASE_URL = "https://proj.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "key";
    process.env.CMS_STORAGE_BUCKET = "cms";
    expect(getFileStorage()).toBeInstanceOf(SupabaseFileStorage);
  });

  it("Deve manter o singleton entre chamadas", () => {
    resetSingleton();
    const first = getFileStorage();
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
