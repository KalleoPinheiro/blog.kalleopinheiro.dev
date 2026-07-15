import { describe, expect, it } from "vitest";
import type { LocalizationConfig } from "@/modules/cms/domain/collection.types";
import type { Field } from "@/modules/cms/domain/field.types";
import {
  localizeRead,
  localizeWrite,
  resolveLocale,
} from "@/modules/cms/domain/locale";

const localization: LocalizationConfig = {
  locales: ["pt", "en"],
  defaultLocale: "pt",
};

const fields: readonly Field[] = [
  { name: "title", type: "text", localized: true },
  { name: "slug", type: "text" },
  {
    name: "meta",
    type: "group",
    fields: [{ name: "description", type: "text", localized: true }],
  },
];

const stored = {
  title: { pt: "Olá", en: "Hello" },
  slug: "ola",
  meta: { description: { pt: "Descrição" } },
};

describe("Dada a localização de documentos", () => {
  it("Deve resolver o locale pedido quando suportado e cair no default quando não", () => {
    expect(resolveLocale(localization, "en")).toBe("en");
    expect(resolveLocale(localization, "fr")).toBe("pt");
    expect(resolveLocale(localization, undefined)).toBe("pt");
  });

  it("Deve achatar campos localizados para o locale pedido", () => {
    const read = localizeRead(fields, stored, localization, "en");
    expect(read.title).toBe("Hello");
    expect(read.slug).toBe("ola");
  });

  it("Deve cair no locale default quando a tradução falta e fallback está ativo", () => {
    const read = localizeRead(fields, stored, localization, "en");
    expect((read.meta as Record<string, unknown>).description).toBe(
      "Descrição",
    );
  });

  it("Deve manter undefined quando fallback está desativado", () => {
    const noFallback: LocalizationConfig = { ...localization, fallback: false };
    const read = localizeRead(fields, stored, noFallback, "en");
    expect((read.meta as Record<string, unknown>).description).toBeUndefined();
  });

  it("Deve retornar o mapa completo quando locale é 'all'", () => {
    const read = localizeRead(fields, stored, localization, "all");
    expect(read.title).toEqual({ pt: "Olá", en: "Hello" });
  });

  it("Deve ignorar valores não-mapa em campos localizados (dados legados)", () => {
    const read = localizeRead(fields, { title: "cru" }, localization, "en");
    expect(read.title).toBe("cru");
  });

  it("Deve mesclar a escrita preservando os demais locales", () => {
    const written = localizeWrite(
      fields,
      { title: "Hi there", meta: { description: "New" } },
      stored,
      localization,
      "en",
    );
    expect(written.title).toEqual({ pt: "Olá", en: "Hi there" });
    expect(written.meta).toEqual({
      description: { pt: "Descrição", en: "New" },
    });
  });

  it("Deve criar o mapa de locales quando o documento é novo", () => {
    const written = localizeWrite(
      fields,
      { title: "Novo", slug: "novo" },
      {},
      localization,
      "pt",
    );
    expect(written).toEqual({ title: { pt: "Novo" }, slug: "novo" });
  });
});
