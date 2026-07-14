// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { handleCmsRequest } from "@/modules/cms/api/cms.controller";
import { InMemoryCmsDocumentRepository } from "@/modules/cms/data/document.repository";
import { InMemoryCmsGlobalRepository } from "@/modules/cms/data/global.repository";
import { InMemoryCmsVersionRepository } from "@/modules/cms/data/version.repository";
import type {
  StoredCmsDocument,
  StoredCmsGlobal,
  StoredCmsVersion,
} from "@/modules/cms/data/stored.types";
import type { CmsConfig } from "@/modules/cms/domain/collection.types";
import type { CmsUser } from "@/modules/cms/domain/document.types";
import { createCmsAuthServiceFromRepository } from "@/modules/cms/services/auth.service";
import { createCms } from "@/modules/cms/services/cms";
import { InMemoryFileStorage } from "@/modules/cms/services/storage";

process.env.AUTH_SECRET = "cms-controller-test-secret";

const admin: CmsUser = {
  id: "admin-1",
  collection: "_admin",
  email: "admin@blog.dev",
};

const config: CmsConfig = {
  collections: [
    {
      slug: "users",
      auth: { useAPIKey: true },
      fields: [{ name: "name", type: "text" }],
      access: { read: () => true },
    },
    {
      slug: "pages",
      versions: { drafts: true },
      fields: [
        { name: "title", type: "text", required: true },
        { name: "slug", type: "text", unique: true },
      ],
      access: {
        read: ({ user }) => (user ? true : { _status: { equals: "published" } }),
      },
    },
    {
      slug: "media",
      upload: { mimeTypes: ["image/"], maxFileSize: 1000 },
      fields: [{ name: "alt", type: "text" }],
      access: { read: () => true },
    },
  ],
  globals: [
    {
      slug: "settings",
      fields: [{ name: "title", type: "text", required: true }],
      access: { read: () => true },
    },
  ],
};

type Deps = Parameters<typeof handleCmsRequest>[0];

let deps: Deps;

beforeEach(() => {
  const documents = new InMemoryCmsDocumentRepository(
    new Map<string, StoredCmsDocument>(),
  );
  const cms = createCms(config, {
    documents,
    versions: new InMemoryCmsVersionRepository(new Map<string, StoredCmsVersion>()),
    globals: new InMemoryCmsGlobalRepository(new Map<string, StoredCmsGlobal>()),
    storage: new InMemoryFileStorage(),
  });
  deps = { cms, auth: createCmsAuthServiceFromRepository(cms, documents) };
});

function request(
  method: string,
  path: string,
  options: {
    body?: unknown;
    headers?: Record<string, string>;
    formData?: FormData;
  } = {},
): Request {
  const init: RequestInit = { method, headers: options.headers };
  if (options.formData) {
    init.body = options.formData;
  } else if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
    init.headers = { "content-type": "application/json", ...options.headers };
  }
  return new Request(`http://localhost:3000/api/cms${path}`, init);
}

function segmentsOf(path: string): string[] {
  return path.split("?")[0].split("/").filter(Boolean);
}

async function call(
  method: string,
  path: string,
  options: Parameters<typeof request>[2] & { fallbackUser?: CmsUser | null } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const { fallbackUser, ...requestOptions } = options;
  const response = await handleCmsRequest(
    deps,
    request(method, path, requestOptions),
    segmentsOf(path),
    { fallbackUser: fallbackUser ?? null },
  );
  return {
    status: response.status,
    json: (await response.json()) as Record<string, unknown>,
  };
}

function dataOf(json: Record<string, unknown>): Record<string, unknown> {
  return json.data as Record<string, unknown>;
}

describe("Dado o controller REST do CMS", () => {
  it("Deve criar (201), listar com envelope paginado e buscar por id", async () => {
    const created = await call("POST", "/pages", {
      body: { title: "Home", slug: "home" },
      fallbackUser: admin,
    });
    expect(created.status).toBe(201);
    const id = String(dataOf(created.json).id);

    const list = await call("GET", "/pages", { fallbackUser: admin });
    expect(list.status).toBe(200);
    expect(dataOf(list.json).totalDocs).toBe(1);

    const byId = await call("GET", `/pages/${id}`, { fallbackUser: admin });
    expect(byId.status).toBe(200);
    expect(dataOf(byId.json).title).toBe("Home");
  });

  it("Deve mapear falhas para 401/403/404/400", async () => {
    const anon = await call("POST", "/pages", { body: { title: "X" } });
    expect(anon.status).toBe(401);

    const unknown = await call("GET", "/nope", { fallbackUser: admin });
    expect(unknown.status).toBe(404);

    const missing = await call("GET", `/pages/${crypto.randomUUID()}`, {
      fallbackUser: admin,
    });
    expect(missing.status).toBe(404);

    const invalid = await call("POST", "/pages", {
      body: {},
      fallbackUser: admin,
    });
    expect(invalid.status).toBe(400);
    expect(
      (invalid.json.error as Record<string, unknown>).issues,
    ).toBeDefined();

    const badWhere = await call("GET", "/pages?where=not-json", {
      fallbackUser: admin,
    });
    expect(badWhere.status).toBe(400);

    const badMethod = await call("PUT", "/pages", { fallbackUser: admin });
    expect(badMethod.status).toBe(405);
  });

  it("Deve aplicar where da query string e devolver apenas publicados a anônimos", async () => {
    await call("POST", "/pages", {
      body: { title: "Pub", slug: "pub" },
      fallbackUser: admin,
    });
    await call("POST", "/pages?draft=true", {
      body: { title: "Draft", slug: "draft" },
      fallbackUser: admin,
    });

    const anonList = await call("GET", "/pages");
    expect(dataOf(anonList.json).totalDocs).toBe(1);

    const filtered = await call(
      "GET",
      `/pages?where=${encodeURIComponent(JSON.stringify({ slug: { equals: "draft" } }))}`,
      { fallbackUser: admin },
    );
    expect(dataOf(filtered.json).totalDocs).toBe(1);
  });

  it("Deve atualizar via PATCH, deletar e listar/restaurar versões", async () => {
    const created = await call("POST", "/pages", {
      body: { title: "V1", slug: "v" },
      fallbackUser: admin,
    });
    const id = String(dataOf(created.json).id);

    const updated = await call("PATCH", `/pages/${id}`, {
      body: { title: "V2" },
      fallbackUser: admin,
    });
    expect(updated.status).toBe(200);
    expect(dataOf(updated.json).title).toBe("V2");

    const versions = await call("GET", `/pages/${id}/versions`, {
      fallbackUser: admin,
    });
    expect(versions.status).toBe(200);
    const versionList = versions.json.data as Array<Record<string, unknown>>;
    expect(versionList.length).toBe(2);

    const oldest = versionList[versionList.length - 1];
    const restored = await call(
      "POST",
      `/pages/versions/${String(oldest.id)}`,
      { fallbackUser: admin },
    );
    expect(restored.status).toBe(200);
    expect(dataOf(restored.json).title).toBe("V1");

    const removed = await call("DELETE", `/pages/${id}`, { fallbackUser: admin });
    expect(removed.status).toBe(200);
    expect((await call("GET", `/pages/${id}`, { fallbackUser: admin })).status).toBe(
      404,
    );
  });

  it("Deve fazer login com cookie httpOnly, me e logout", async () => {
    await call("POST", "/users", {
      body: { email: "k@blog.dev", password: "senha-forte", name: "K" },
      fallbackUser: admin,
    });

    const badLogin = await call("POST", "/users/login", {
      body: { email: "k@blog.dev", password: "errada!!" },
    });
    expect(badLogin.status).toBe(401);

    const badBody = await call("POST", "/users/login", { body: { email: 1 } });
    expect(badBody.status).toBe(400);

    const response = await handleCmsRequest(
      deps,
      request("POST", "/users/login", {
        body: { email: "k@blog.dev", password: "senha-forte" },
      }),
      ["users", "login"],
    );
    expect(response.status).toBe(200);
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("cms-token=");
    expect(cookie).toContain("HttpOnly");
    const login = (await response.json()) as {
      data: { token: string; user: Record<string, unknown> };
    };
    expect(login.data.user.email).toBe("k@blog.dev");

    const me = await call("GET", "/users/me", {
      headers: { authorization: `Bearer ${login.data.token}` },
    });
    expect(me.status).toBe(200);
    expect(
      (dataOf(me.json).user as Record<string, unknown>).email,
    ).toBe("k@blog.dev");

    const meCookie = await call("GET", "/users/me", {
      headers: { cookie: `cms-token=${login.data.token}` },
    });
    expect(
      (dataOf(meCookie.json).user as Record<string, unknown>).email,
    ).toBe("k@blog.dev");

    const meAnon = await call("GET", "/users/me");
    expect(dataOf(meAnon.json).user).toBeNull();

    const logout = await handleCmsRequest(
      deps,
      request("POST", "/users/logout"),
      ["users", "logout"],
    );
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("Deve regenerar API key apenas para o próprio usuário ou admin e autenticar com ela", async () => {
    const created = await call("POST", "/users", {
      body: { email: "k@blog.dev", password: "senha-forte" },
      fallbackUser: admin,
    });
    const id = String(dataOf(created.json).id);

    expect((await call("POST", `/users/${id}/api-key`)).status).toBe(401);

    const regen = await call("POST", `/users/${id}/api-key`, {
      fallbackUser: admin,
    });
    expect(regen.status).toBe(200);
    const apiKey = String(dataOf(regen.json).apiKey);

    const viaKey = await call("GET", "/users/me", {
      headers: { authorization: `users API-Key ${apiKey}` },
    });
    expect(
      (dataOf(viaKey.json).user as Record<string, unknown>).email,
    ).toBe("k@blog.dev");
  });

  it("Deve aceitar multipart com arquivo + _payload no create de uploads", async () => {
    const form = new FormData();
    form.set("_payload", JSON.stringify({ alt: "Foto" }));
    form.set(
      "file",
      new File([new Uint8Array([1, 2, 3])], "foto.png", { type: "image/png" }),
    );
    const created = await call("POST", "/media", {
      formData: form,
      fallbackUser: admin,
    });
    expect(created.status).toBe(201);
    expect(dataOf(created.json).filename).toBe("foto.png");
    expect(dataOf(created.json).alt).toBe("Foto");

    const badPayload = new FormData();
    badPayload.set("_payload", "{nope");
    expect(
      (await call("POST", "/media", { formData: badPayload, fallbackUser: admin }))
        .status,
    ).toBe(400);
  });

  it("Deve ler e atualizar globals mapeando as falhas", async () => {
    const empty = await call("GET", "/globals/settings");
    expect(empty.status).toBe(200);

    const forbidden = await call("POST", "/globals/settings", {
      body: { title: "Site" },
    });
    expect(forbidden.status).toBe(401);

    const updated = await call("POST", "/globals/settings", {
      body: { title: "Site" },
      fallbackUser: admin,
    });
    expect(updated.status).toBe(200);
    expect(dataOf(updated.json).title).toBe("Site");

    expect((await call("GET", "/globals/nope")).status).toBe(404);
    expect(
      (await call("DELETE", "/globals/settings", { fallbackUser: admin })).status,
    ).toBe(405);
  });

  it("Deve responder 404 na raiz e para rotas profundas desconhecidas", async () => {
    expect((await call("GET", "/")).status).toBe(404);
    expect((await call("GET", "/pages/a/b/c")).status).toBe(404);
  });
});
