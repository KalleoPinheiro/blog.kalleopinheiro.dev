import { describe, expect, it } from "vitest";
import {
  combineWhere,
  getByPath,
  matchesWhere,
  parseWhereParam,
} from "@/modules/cms/domain/where";

const doc = {
  title: "Meu primeiro post",
  views: 42,
  featured: true,
  tags: ["cms", "typescript"],
  meta: { description: "Um post sobre CMS" },
  publishedAt: "2026-07-01T00:00:00.000Z",
  coverUrl: null,
};

describe("Dado o matcher de where-queries", () => {
  it("Deve ler caminhos com dot-notation quando o campo é aninhado", () => {
    expect(getByPath(doc, "meta.description")).toBe("Um post sobre CMS");
    expect(getByPath(doc, "meta.missing.deep")).toBeUndefined();
  });

  it("Deve casar equals e not_equals quando os valores são escalares", () => {
    expect(matchesWhere({ title: { equals: "Meu primeiro post" } }, doc)).toBe(
      true,
    );
    expect(matchesWhere({ views: { not_equals: 42 } }, doc)).toBe(false);
  });

  it("Deve casar equals quando o valor é um array idêntico", () => {
    expect(matchesWhere({ tags: { equals: ["cms", "typescript"] } }, doc)).toBe(
      true,
    );
  });

  it("Deve casar in e not_in quando o valor pertence à lista", () => {
    expect(matchesWhere({ views: { in: [41, 42] } }, doc)).toBe(true);
    expect(matchesWhere({ views: { not_in: [41, 42] } }, doc)).toBe(false);
  });

  it("Deve casar like sem diferenciar maiúsculas quando o campo é texto", () => {
    expect(matchesWhere({ title: { like: "PRIMEIRO" } }, doc)).toBe(true);
    expect(matchesWhere({ views: { like: "4" } }, doc)).toBe(false);
  });

  it("Deve casar contains para substring e para pertencimento em arrays", () => {
    expect(matchesWhere({ title: { contains: "post" } }, doc)).toBe(true);
    expect(matchesWhere({ tags: { contains: "cms" } }, doc)).toBe(true);
    expect(matchesWhere({ tags: { contains: "python" } }, doc)).toBe(false);
  });

  it("Deve tratar exists considerando null como ausente", () => {
    expect(matchesWhere({ coverUrl: { exists: true } }, doc)).toBe(false);
    expect(matchesWhere({ coverUrl: { exists: false } }, doc)).toBe(true);
    expect(matchesWhere({ title: { exists: true } }, doc)).toBe(true);
  });

  it("Deve comparar greater_than/less_than para números e strings", () => {
    expect(matchesWhere({ views: { greater_than: 40 } }, doc)).toBe(true);
    expect(matchesWhere({ views: { greater_than_equal: 42 } }, doc)).toBe(true);
    expect(matchesWhere({ views: { less_than: 42 } }, doc)).toBe(false);
    expect(matchesWhere({ views: { less_than_equal: 42 } }, doc)).toBe(true);
    expect(
      matchesWhere({ publishedAt: { greater_than: "2026-06-30" } }, doc),
    ).toBe(true);
    expect(matchesWhere({ views: { greater_than: "40" } }, doc)).toBe(false);
  });

  it("Deve combinar and/or aninhados quando a query é composta", () => {
    const where = {
      and: [
        { featured: { equals: true } },
        {
          or: [{ views: { greater_than: 100 } }, { tags: { contains: "cms" } }],
        },
      ],
    };
    expect(matchesWhere(where, doc)).toBe(true);
    expect(matchesWhere({ and: [{ featured: { equals: false } }] }, doc)).toBe(
      false,
    );
  });

  it("Deve rejeitar operadores desconhecidos quando presentes na condição", () => {
    expect(matchesWhere({ title: { near: "post" } } as never, doc)).toBe(false);
  });

  it("Deve combinar cláusulas com AND quando ambas existem", () => {
    expect(combineWhere(undefined, undefined)).toBeUndefined();
    const base = { a: { equals: 1 } };
    const extra = { b: { equals: 2 } };
    expect(combineWhere(base, undefined)).toBe(base);
    expect(combineWhere(undefined, extra)).toBe(extra);
    expect(combineWhere(base, extra)).toEqual({ and: [base, extra] });
  });
});

describe("Dado o parser de where na query string", () => {
  it("Deve aceitar a forma JSON quando o param where é um objeto", () => {
    const params = new URLSearchParams({
      where: JSON.stringify({ title: { equals: "cms" } }),
    });
    expect(parseWhereParam(params)).toEqual({
      ok: true,
      where: { title: { equals: "cms" } },
    });
  });

  it("Deve rejeitar a forma JSON quando o param where é inválido", () => {
    expect(parseWhereParam(new URLSearchParams({ where: "not-json" })).ok).toBe(
      false,
    );
    expect(parseWhereParam(new URLSearchParams({ where: "[1,2]" })).ok).toBe(
      false,
    );
  });

  it("Deve aceitar a forma bracket com coerção de escalares", () => {
    const params = new URLSearchParams();
    params.set("where[views][greater_than]", "40");
    params.set("where[featured][equals]", "true");
    const result = parseWhereParam(params);
    expect(result).toEqual({
      ok: true,
      where: { views: { greater_than: 40 }, featured: { equals: true } },
    });
  });

  it("Deve normalizar índices numéricos em arrays para or/and", () => {
    const params = new URLSearchParams();
    params.set("where[or][0][status][equals]", "draft");
    params.set("where[or][1][status][equals]", "published");
    const result = parseWhereParam(params);
    expect(result).toEqual({
      ok: true,
      where: {
        or: [
          { status: { equals: "draft" } },
          { status: { equals: "published" } },
        ],
      },
    });
  });

  it("Deve retornar undefined quando não há params de where", () => {
    expect(parseWhereParam(new URLSearchParams({ limit: "10" }))).toEqual({
      ok: true,
      where: undefined,
    });
  });
});
