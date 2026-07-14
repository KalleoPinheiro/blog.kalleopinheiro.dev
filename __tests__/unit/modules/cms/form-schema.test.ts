import { describe, expect, it } from "vitest";
import {
  toCollectionFormSchema,
  toGlobalFormSchema,
} from "@/modules/cms/api/form-schema";
import type { CollectionConfig } from "@/modules/cms/domain/collection.types";

const collection: CollectionConfig = {
  slug: "pages",
  labels: { singular: "Página", plural: "Páginas" },
  auth: true,
  upload: true,
  versions: { drafts: true },
  admin: { useAsTitle: "title", defaultColumns: ["title", "slug"] },
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
      localized: true,
      validate: () => true,
      access: { read: () => true },
    },
    { name: "internal", type: "text", admin: { hidden: true } },
    {
      name: "status",
      type: "select",
      options: [{ label: "Ok", value: "ok" }],
      hasMany: true,
    },
    { name: "kind", type: "radio", options: [{ label: "A", value: "a" }] },
    { name: "category", type: "relationship", relationTo: "categories" },
    { name: "cover", type: "upload", relationTo: "media" },
    {
      name: "seo",
      type: "group",
      fields: [{ name: "metaTitle", type: "text" }],
    },
    {
      name: "layout",
      type: "blocks",
      blocks: [
        {
          slug: "hero",
          labels: { singular: "Hero", plural: "Heroes" },
          fields: [{ name: "heading", type: "text" }],
        },
      ],
    },
  ],
};

describe("Dado o form-schema serializável do admin", () => {
  it("Deve serializar a collection sem funções, com flags e campos implícitos", () => {
    const schema = toCollectionFormSchema(collection, {
      locales: ["pt", "en"],
      defaultLocale: "pt",
    });
    expect(schema.labelSingular).toBe("Página");
    expect(schema.hasDrafts).toBe(true);
    expect(schema.isAuth).toBe(true);
    expect(schema.isUpload).toBe(true);
    expect(schema.locales).toEqual(["pt", "en"]);
    expect(JSON.parse(JSON.stringify(schema))).toEqual(schema);

    const names = schema.fields.map((field) => field.name);
    expect(names).toContain("email");
    expect(names).toContain("filename");
    expect(names).not.toContain("internal");

    const title = schema.fields.find((field) => field.name === "title");
    expect(title).toMatchObject({ required: true, localized: true });
    const status = schema.fields.find((field) => field.name === "status");
    expect(status?.options).toEqual([{ label: "Ok", value: "ok" }]);
    expect(status?.hasMany).toBe(true);
    const category = schema.fields.find((field) => field.name === "category");
    expect(category?.relationTo).toBe("categories");
    const seo = schema.fields.find((field) => field.name === "seo");
    expect(seo?.fields?.[0].name).toBe("metaTitle");
    const layout = schema.fields.find((field) => field.name === "layout");
    expect(layout?.blocks?.[0]).toMatchObject({ slug: "hero", label: "Hero" });
  });

  it("Deve usar defaults quando labels/admin não são declarados", () => {
    const schema = toCollectionFormSchema({
      slug: "things",
      fields: [{ name: "a", type: "text" }],
    });
    expect(schema.labelPlural).toBe("things");
    expect(schema.useAsTitle).toBe("id");
    expect(schema.defaultColumns).toEqual(["id"]);
    expect(schema.locales).toEqual([]);
  });

  it("Deve serializar globals com label e locales", () => {
    const schema = toGlobalFormSchema(
      { slug: "settings", fields: [{ name: "title", type: "text" }] },
      { locales: ["pt"], defaultLocale: "pt" },
    );
    expect(schema.label).toBe("settings");
    expect(schema.fields).toHaveLength(1);
    expect(schema.defaultLocale).toBe("pt");
  });
});
