// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  getCmsDocumentRepository,
  PostgresCmsDocumentRepository,
} from "@/modules/cms/data/document.repository";
import {
  getCmsGlobalRepository,
  PostgresCmsGlobalRepository,
} from "@/modules/cms/data/global.repository";
import {
  getCmsVersionRepository,
  PostgresCmsVersionRepository,
} from "@/modules/cms/data/version.repository";

describe("Dadas as fábricas de repositório do CMS", () => {
  it("Deve retornar sempre os adapters Postgres (único modo de persistência)", () => {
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
