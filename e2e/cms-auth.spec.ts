import { expect, test } from "@playwright/test";
import { asJson, loginAsBlogAdmin, resetDatabase } from "./helpers";

interface LoginData {
  readonly token: string;
  readonly exp: number;
  readonly user: { readonly id: string; readonly email: string };
}
interface CreatedUser {
  readonly id: string;
}

/** Part (e): auth for `auth: true` collections — login, lockout, API keys. */
test.describe("Dado a auth de collections do CMS", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase();
    await loginAsBlogAdmin(page);
  });

  test("Deve definir um cookie httpOnly e retornar o token ao logar com sucesso", async ({
    page,
    request,
  }) => {
    const email = "cookie@example.com";
    const password = "senha12345";
    const created = await asJson<CreatedUser>(
      await page.request.post("/api/cms/users", {
        data: { email, name: "Cookie", password },
      }),
    );
    expect(created.status).toBe(201);

    const login = await request.post("/api/cms/users/login", {
      data: { email, password },
    });
    expect(login.status()).toBe(200);
    const body = (await login.json()) as { data: LoginData };
    expect(typeof body.data.token).toBe("string");
    expect(body.data.user.email).toBe(email);

    const setCookie = login
      .headersArray()
      .filter((header) => header.name.toLowerCase() === "set-cookie")
      .map((header) => header.value)
      .join(";");
    expect(setCookie).toContain("cms-token=");
    expect(setCookie.toLowerCase()).toContain("httponly");
  });

  test("Deve autenticar via Bearer no endpoint me", async ({
    page,
    request,
  }) => {
    const email = "bearer@example.com";
    const password = "senha12345";
    await page.request.post("/api/cms/users", {
      data: { email, name: "Bearer", password },
    });

    const login = await request.post("/api/cms/users/login", {
      data: { email, password },
    });
    const { data } = (await login.json()) as { data: LoginData };

    const me = await asJson<{ user: { email: string } | null }>(
      await request.get("/api/cms/users/me", {
        headers: { authorization: `Bearer ${data.token}` },
      }),
    );
    expect(me.status).toBe(200);
    expect(me.body.data?.user?.email).toBe(email);
  });

  test("Deve retornar 401 para credenciais inválidas", async ({
    page,
    request,
  }) => {
    const email = "invalido@example.com";
    await page.request.post("/api/cms/users", {
      data: { email, name: "Invalido", password: "senhacorreta1" },
    });

    const response = await asJson(
      await request.post("/api/cms/users/login", {
        data: { email, password: "senhaerrada1" },
      }),
    );
    expect(response.status).toBe(401);
  });

  test("Deve bloquear a conta com 423 após 5 tentativas consecutivas de falha", async ({
    page,
    request,
  }) => {
    const email = "lockout@example.com";
    const password = "senhacorreta1";
    await page.request.post("/api/cms/users", {
      data: { email, name: "Lockout", password },
    });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failed = await asJson(
        await request.post("/api/cms/users/login", {
          data: { email, password: "senhaerrada1" },
        }),
      );
      expect(failed.status).toBe(401);
    }

    // The 6th attempt is locked even with the correct password — the lock is
    // checked before the password comparison (see auth.service.ts `login`).
    const lockedAttempt = await asJson(
      await request.post("/api/cms/users/login", { data: { email, password } }),
    );
    expect(lockedAttempt.status).toBe(423);
  });

  test("Deve limpar o cookie de sessão ao fazer logout", async ({
    page,
    request,
  }) => {
    const email = "logout@example.com";
    const password = "senha12345";
    await page.request.post("/api/cms/users", {
      data: { email, name: "Logout", password },
    });
    await request.post("/api/cms/users/login", { data: { email, password } });

    const beforeLogout = await request.storageState();
    expect(
      beforeLogout.cookies.some((cookie) => cookie.name === "cms-token"),
    ).toBe(true);

    await request.post("/api/cms/users/logout");

    const afterLogout = await request.storageState();
    expect(
      afterLogout.cookies.some((cookie) => cookie.name === "cms-token"),
    ).toBe(false);
  });

  test("Deve regenerar a própria API key e autenticar com ela", async ({
    page,
    request,
  }) => {
    const email = "apikey-self@example.com";
    const password = "senha12345";
    await page.request.post("/api/cms/users", {
      data: { email, name: "API Key", password },
    });

    const login = await request.post("/api/cms/users/login", {
      data: { email, password },
    });
    const { data } = (await login.json()) as { data: LoginData };

    const regenerated = await asJson<{ apiKey: string }>(
      await request.post(`/api/cms/users/${data.user.id}/api-key`, {
        headers: { authorization: `Bearer ${data.token}` },
      }),
    );
    expect(regenerated.status).toBe(200);
    expect(typeof regenerated.body.data?.apiKey).toBe("string");

    const me = await asJson<{ user: { email: string } | null }>(
      await request.get("/api/cms/users/me", {
        headers: {
          authorization: `users API-Key ${regenerated.body.data?.apiKey}`,
        },
      }),
    );
    expect(me.status).toBe(200);
    expect(me.body.data?.user?.email).toBe(email);
  });

  test("Deve retornar 403 ao tentar regenerar a API key de outro usuário", async ({
    page,
    request,
  }) => {
    const userA = await asJson<CreatedUser>(
      await page.request.post("/api/cms/users", {
        data: { email: "a@example.com", name: "A", password: "senha12345" },
      }),
    );
    const userB = await asJson<CreatedUser>(
      await page.request.post("/api/cms/users", {
        data: { email: "b@example.com", name: "B", password: "senha12345" },
      }),
    );

    const loginA = await request.post("/api/cms/users/login", {
      data: { email: "a@example.com", password: "senha12345" },
    });
    const { data } = (await loginA.json()) as { data: LoginData };

    const response = await asJson(
      await request.post(`/api/cms/users/${userB.body.data?.id}/api-key`, {
        headers: { authorization: `Bearer ${data.token}` },
      }),
    );
    expect(response.status).toBe(403);
    expect(userA.status).toBe(201);
  });
});
