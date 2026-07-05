import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// External driver/ORM are mocked: these are unit tests, so no real Postgres
// connection is opened (CLAUDE.md — isolate units, mock external dependencies).
const poolOnMock = vi.fn();
const poolMock = vi.fn(function poolConstructor(
  this: { marker: string; on: typeof poolOnMock },
  _options: Record<string, unknown>,
) {
  this.marker = "pg-pool";
  this.on = poolOnMock;
});
vi.mock("pg", () => ({ Pool: poolMock, default: { Pool: poolMock } }));
vi.mock("drizzle-orm/node-postgres", () => ({
  drizzle: vi.fn(() => ({ marker: "drizzle-instance" })),
}));

describe("Dado o cliente de banco (getDb)", () => {
  beforeEach(() => {
    vi.resetModules();
    poolMock.mockClear();
    poolOnMock.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve lançar erro claro quando DATABASE_URL está ausente (sem fallback silencioso)", async () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "");
    const { getDb } = await import("@/modules/shared/database/client");

    // Act + Assert
    expect(() => getDb()).toThrowError(/DATABASE_URL is required/);
  });

  it("Deve reutilizar a mesma instância (singleton) quando DATABASE_URL está definida", async () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "postgres://user:pass@localhost:5432/blog");
    const { getDb } = await import("@/modules/shared/database/client");

    // Act
    const first = getDb();
    const second = getDb();

    // Assert
    expect(second).toBe(first);
  });

  it("Deve configurar o pool com concorrência e timeouts (nunca uma conexão única sem timeout)", async () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "postgres://user:pass@localhost:5432/blog");
    const { getDb } = await import("@/modules/shared/database/client");

    // Act
    getDb();

    // Assert — max > 1 evita serializar queries concorrentes na mesma
    // invocação; os timeouts fazem uma conexão/query presa falhar rápido em
    // vez de pendurar a função até o teto da plataforma (504 de 300s).
    // `statement_timeout` não é usado: é um GUC de startup packet que o
    // Supavisor em modo transaction não preserva entre reatribuições de
    // backend; `query_timeout` é aplicado no cliente e não depende disso.
    expect(poolMock).toHaveBeenCalledTimes(1);
    const options = poolMock.mock.calls[0][0] as Record<string, unknown>;
    expect(options.connectionString).toBe(
      "postgres://user:pass@localhost:5432/blog",
    );
    expect(options.max).toBeGreaterThan(1);
    expect(options.connectionTimeoutMillis).toBeGreaterThan(0);
    expect(options.query_timeout).toBeGreaterThan(0);
    expect(options.statement_timeout).toBeUndefined();
  });

  it("Deve registrar um handler de erro no pool para não derrubar o processo em conexões ociosas quebradas", async () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "postgres://user:pass@localhost:5432/blog");
    const { getDb } = await import("@/modules/shared/database/client");

    // Act
    getDb();

    // Assert — pg.Pool é um EventEmitter; sem este handler, um erro em
    // conexão ociosa (drop de rede, socket reciclado pelo Supavisor) sobe
    // como exceção não tratada e derruba o processo.
    expect(poolOnMock).toHaveBeenCalledWith("error", expect.any(Function));
  });
});
