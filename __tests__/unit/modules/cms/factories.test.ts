// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getCmsDocumentRepository,
  InMemoryCmsDocumentRepository,
  PostgresCmsDocumentRepository,
} from "@/modules/cms/data/document.repository";
import {
  getCmsGlobalRepository,
  InMemoryCmsGlobalRepository,
  PostgresCmsGlobalRepository,
} from "@/modules/cms/data/global.repository";
import {
  getCmsVersionRepository,
  InMemoryCmsVersionRepository,
  PostgresCmsVersionRepository,
} from "@/modules/cms/data/version.repository";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

afterEach(() => {
  delete process.env.DATABASE_URL;
});

describe("Dadas as fábricas de repositório por modo de persistência", () => {
  it("Deve retornar os adapters in-memory em modo de teste sem DATABASE_URL", () => {
    delete process.env.DATABASE_URL;
    expect(getCmsDocumentRepository()).toBeInstanceOf(
      InMemoryCmsDocumentRepository,
    );
    expect(getCmsVersionRepository()).toBeInstanceOf(
      InMemoryCmsVersionRepository,
    );
    expect(getCmsGlobalRepository()).toBeInstanceOf(
      InMemoryCmsGlobalRepository,
    );
  });

  it("Deve retornar os adapters Postgres quando DATABASE_URL está presente", () => {
    process.env.DATABASE_URL = "postgres://fake";
    expect(getCmsDocumentRepository()).toBeInstanceOf(
      PostgresCmsDocumentRepository,
    );
    expect(getCmsVersionRepository()).toBeInstanceOf(
      PostgresCmsVersionRepository,
    );
    expect(getCmsGlobalRepository()).toBeInstanceOf(
      PostgresCmsGlobalRepository,
    );
  });
});
