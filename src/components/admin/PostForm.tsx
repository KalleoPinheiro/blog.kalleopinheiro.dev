"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { CATEGORIES, type Post } from "@/lib/posts";
import {
  adminCreatePost,
  adminUpdatePost,
} from "@/modules/posts/actions/admin.actions";

const FIELD_CLASS =
  "h-10 px-3 rounded-md text-[14px] gradient-border outline-none w-full";
const FIELD_STYLE = {
  background: "var(--surface)",
  color: "var(--text)",
} as const;

export function PostForm({
  postId,
  initial,
}: {
  postId?: string;
  initial?: Partial<Post>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const input = {
      slug: String(form.get("slug") ?? "").trim(),
      title: String(form.get("title") ?? "").trim(),
      excerpt: String(form.get("excerpt") ?? "").trim(),
      category: String(form.get("category") ?? ""),
      date: String(form.get("date") ?? "").trim(),
      readMin: Number(form.get("readMin") ?? 0),
      author: String(form.get("author") ?? "").trim(),
      featured: form.get("featured") === "on",
      tags: String(form.get("tags") ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };

    startTransition(async () => {
      const result = postId
        ? await adminUpdatePost(postId, input)
        : await adminCreatePost(input);
      if (result.success) {
        router.push("/admin");
        router.refresh();
        return;
      }
      setError(result.error);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 max-w-[640px]">
      <Field label="Título">
        <input
          name="title"
          required
          defaultValue={initial?.title}
          className={FIELD_CLASS}
          style={FIELD_STYLE}
        />
      </Field>
      <Field label="Slug (kebab-case)">
        <input
          name="slug"
          required
          defaultValue={initial?.slug}
          className={FIELD_CLASS}
          style={FIELD_STYLE}
        />
      </Field>
      <Field label="Resumo">
        <textarea
          name="excerpt"
          required
          defaultValue={initial?.excerpt}
          rows={3}
          className={`${FIELD_CLASS} h-auto py-2`}
          style={FIELD_STYLE}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Categoria">
          <select
            name="category"
            defaultValue={initial?.category ?? "dev"}
            className={FIELD_CLASS}
            style={FIELD_STYLE}
          >
            {Object.entries(CATEGORIES).map(([key, value]) => (
              <option key={key} value={key}>
                {value.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Min. de leitura">
          <input
            name="readMin"
            type="number"
            min={1}
            required
            defaultValue={initial?.readMin ?? 5}
            className={FIELD_CLASS}
            style={FIELD_STYLE}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Data (ex.: 12 Mai 2026)">
          <input
            name="date"
            required
            defaultValue={initial?.date}
            className={FIELD_CLASS}
            style={FIELD_STYLE}
          />
        </Field>
        <Field label="Autor">
          <input
            name="author"
            required
            defaultValue={initial?.author ?? "Kalleo Pinheiro"}
            className={FIELD_CLASS}
            style={FIELD_STYLE}
          />
        </Field>
      </div>
      <Field label="Tags (separadas por vírgula)">
        <input
          name="tags"
          defaultValue={initial?.tags?.join(", ")}
          className={FIELD_CLASS}
          style={FIELD_STYLE}
        />
      </Field>
      <label
        className="flex items-center gap-2 text-[14px]"
        style={{ color: "var(--text-2)" }}
      >
        <input
          name="featured"
          type="checkbox"
          defaultChecked={initial?.featured}
        />
        Post em destaque
      </label>

      {error ? (
        <p
          className="text-[13px]"
          style={{ color: "var(--accent-amber)" }}
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="h-10 rounded-md text-[14px] font-medium gradient-border card-hover disabled:opacity-60 self-start px-6"
        style={FIELD_STYLE}
      >
        {pending ? "Salvando…" : postId ? "Salvar alterações" : "Criar post"}
      </button>
    </form>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the form control is provided via children
    <label className="flex flex-col gap-1.5">
      <span
        className="text-[12.5px] font-mono"
        style={{ color: "var(--text-2)" }}
      >
        {label}
      </span>
      {children}
    </label>
  );
}
