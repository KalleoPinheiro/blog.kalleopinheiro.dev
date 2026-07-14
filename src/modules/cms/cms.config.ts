/**
 * The site's CMS instance (docs/cms.md): collections and globals declared as
 * config, Payload-style. Everything else — validation, REST API, admin UI,
 * versions, localization, auth, uploads — derives from this file.
 */

import type { CmsConfig } from "./domain/collection.types";
import type { CmsUser } from "./domain/document.types";

/** Blog-admin session or a CMS user with the admin role. */
function isAdmin(user: CmsUser | null): boolean {
  if (!user) {
    return false;
  }
  return (
    user.collection === "_admin" ||
    (user.collection === "users" && user.role === "admin")
  );
}

/** Any authenticated actor (CMS user or blog admin). */
function isEditor(user: CmsUser | null): boolean {
  return user !== null;
}

export const cmsConfig: CmsConfig = {
  localization: { locales: ["pt", "en"], defaultLocale: "pt" },
  collections: [
    {
      slug: "users",
      labels: { singular: "Usuário", plural: "Usuários" },
      auth: { useAPIKey: true, tokenExpiration: 7200 },
      admin: { useAsTitle: "email", defaultColumns: ["email", "name", "role"] },
      access: {
        read: ({ user, id }) =>
          isAdmin(user) || (user !== null && user.id === id)
            ? true
            : user !== null
              ? { id: { equals: user.id } }
              : false,
        create: ({ user }) => isAdmin(user),
        update: ({ user, id }) => isAdmin(user) || user?.id === id,
        delete: ({ user }) => isAdmin(user),
      },
      fields: [
        { name: "name", type: "text", required: true },
        {
          name: "role",
          type: "select",
          required: true,
          defaultValue: "editor",
          options: [
            { label: "Admin", value: "admin" },
            { label: "Editor", value: "editor" },
          ],
          access: {
            update: ({ user }) => isAdmin(user),
          },
        },
      ],
    },
    {
      slug: "media",
      labels: { singular: "Mídia", plural: "Mídias" },
      upload: {
        staticDir: "media",
        mimeTypes: ["image/", "application/pdf"],
        maxFileSize: 5 * 1024 * 1024,
      },
      admin: {
        useAsTitle: "filename",
        defaultColumns: ["filename", "mimeType", "alt"],
      },
      access: {
        read: () => true,
        create: ({ user }) => isEditor(user),
        update: ({ user }) => isEditor(user),
        delete: ({ user }) => isAdmin(user),
      },
      fields: [
        { name: "alt", type: "text", localized: true },
        { name: "caption", type: "textarea", localized: true },
      ],
    },
    {
      slug: "categories",
      labels: { singular: "Categoria", plural: "Categorias" },
      admin: { useAsTitle: "name", defaultColumns: ["name", "slug"] },
      access: {
        read: () => true,
        create: ({ user }) => isEditor(user),
        update: ({ user }) => isEditor(user),
        delete: ({ user }) => isAdmin(user),
      },
      fields: [
        { name: "name", type: "text", required: true, localized: true },
        {
          name: "slug",
          type: "text",
          required: true,
          unique: true,
          validate: (value) =>
            typeof value === "string" && /^[a-z0-9-]+$/.test(value)
              ? true
              : "Use apenas letras minúsculas, números e hífens",
        },
        { name: "description", type: "textarea", localized: true },
      ],
    },
    {
      slug: "pages",
      labels: { singular: "Página", plural: "Páginas" },
      versions: { drafts: true, maxPerDoc: 25 },
      defaultSort: "-createdAt",
      admin: {
        useAsTitle: "title",
        defaultColumns: ["title", "slug", "_status", "updatedAt"],
      },
      access: {
        // Public reads see only published pages; editors see everything.
        read: ({ user }) =>
          isEditor(user) ? true : { _status: { equals: "published" } },
        create: ({ user }) => isEditor(user),
        update: ({ user }) => isEditor(user),
        delete: ({ user }) => isAdmin(user),
      },
      hooks: {
        beforeChange: [
          ({ data }) => {
            // Auto-slug from the title on first write.
            if (data && typeof data.title === "string" && !data.slug) {
              return {
                ...data,
                slug: data.title
                  .toLowerCase()
                  .normalize("NFD")
                  .replaceAll(/[\u0300-\u036f]/g, "")
                  .replaceAll(/[^a-z0-9\s-]/g, "")
                  .trim()
                  .replaceAll(/\s+/g, "-"),
              };
            }
            return undefined;
          },
        ],
      },
      fields: [
        { name: "title", type: "text", required: true, localized: true },
        {
          name: "slug",
          type: "text",
          unique: true,
          validate: (value) =>
            typeof value === "string" && /^[a-z0-9-]+$/.test(value)
              ? true
              : "Use apenas letras minúsculas, números e hífens",
        },
        { name: "excerpt", type: "textarea", localized: true },
        { name: "content", type: "richText", localized: true },
        { name: "publishedAt", type: "date" },
        { name: "featured", type: "checkbox", defaultValue: false },
        { name: "category", type: "relationship", relationTo: "categories" },
        { name: "cover", type: "upload", relationTo: "media" },
        {
          name: "tags",
          type: "select",
          hasMany: true,
          options: [
            { label: "Engenharia", value: "engineering" },
            { label: "IA", value: "ai" },
            { label: "Carreira", value: "career" },
            { label: "Web", value: "web" },
          ],
        },
        {
          name: "seo",
          type: "group",
          fields: [
            { name: "metaTitle", type: "text", localized: true, maxLength: 70 },
            {
              name: "metaDescription",
              type: "textarea",
              localized: true,
              maxLength: 160,
            },
          ],
        },
        {
          name: "layout",
          type: "blocks",
          blocks: [
            {
              slug: "hero",
              labels: { singular: "Hero", plural: "Heroes" },
              fields: [
                {
                  name: "heading",
                  type: "text",
                  required: true,
                  localized: true,
                },
                { name: "subheading", type: "text", localized: true },
                { name: "image", type: "upload", relationTo: "media" },
              ],
            },
            {
              slug: "quote",
              labels: { singular: "Citação", plural: "Citações" },
              fields: [
                { name: "text", type: "textarea", required: true },
                { name: "author", type: "text" },
              ],
            },
            {
              slug: "cta",
              labels: { singular: "CTA", plural: "CTAs" },
              fields: [
                { name: "label", type: "text", required: true },
                { name: "href", type: "text", required: true },
              ],
            },
          ],
        },
      ],
    },
  ],
  globals: [
    {
      slug: "site-settings",
      label: "Configurações do site",
      access: {
        read: () => true,
        update: ({ user }) => isAdmin(user),
      },
      fields: [
        { name: "siteTitle", type: "text", required: true, localized: true },
        { name: "tagline", type: "textarea", localized: true },
        {
          name: "postsPerPage",
          type: "number",
          min: 1,
          max: 50,
          defaultValue: 10,
        },
        {
          name: "social",
          type: "array",
          fields: [
            { name: "label", type: "text", required: true },
            { name: "url", type: "text", required: true },
          ],
        },
      ],
    },
  ],
};
