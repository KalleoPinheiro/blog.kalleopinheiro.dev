"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CollectionFormSchema } from "@/modules/cms/api/form-schema";
import { FieldInput } from "./FieldInput";

interface DocumentFormProps {
  readonly schema: CollectionFormSchema;
  readonly documentId?: string;
  readonly initialData?: Readonly<Record<string, unknown>>;
}

interface ApiIssue {
  readonly path: string;
  readonly message: string;
}

/** Config-driven create/edit form posting to the CMS REST API. */
export function DocumentForm({
  schema,
  documentId,
  initialData,
}: DocumentFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>({
    ...initialData,
  });
  const [password, setPassword] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [locale, setLocale] = useState(schema.defaultLocale);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<readonly ApiIssue[]>([]);
  const [saving, setSaving] = useState(false);

  const isEdit = documentId !== undefined;
  const listPath = `/admin/cms/collections/${schema.slug}`;

  async function switchLocale(next: string): Promise<void> {
    setLocale(next);
    if (!isEdit) {
      return;
    }
    const response = await fetch(
      `/api/cms/${schema.slug}/${documentId}?locale=${next}&depth=0&draft=true`,
    );
    if (response.ok) {
      const json = (await response.json()) as {
        data?: Record<string, unknown>;
      };
      setValues({ ...json.data });
    }
  }

  function buildPayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    for (const field of schema.fields) {
      if (field.readOnly) {
        continue;
      }
      const value = values[field.name];
      if (value !== undefined) {
        payload[field.name] = value;
      }
    }
    if (schema.isAuth && password !== "") {
      payload.password = password;
    }
    if (schema.hasDrafts && typeof values._status === "string") {
      payload._status = values._status;
    }
    return payload;
  }

  async function save(draft: boolean): Promise<void> {
    setSaving(true);
    setError(null);
    setIssues([]);
    try {
      const query = new URLSearchParams();
      if (locale) {
        query.set("locale", locale);
      }
      if (draft) {
        query.set("draft", "true");
      }
      const url = isEdit
        ? `/api/cms/${schema.slug}/${documentId}?${query}`
        : `/api/cms/${schema.slug}?${query}`;

      const payload = buildPayload();
      let init: RequestInit;
      if (schema.isUpload && file) {
        const form = new FormData();
        form.set("_payload", JSON.stringify(payload));
        form.set("file", file);
        init = { method: isEdit ? "PATCH" : "POST", body: form };
      } else {
        init = {
          method: isEdit ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        };
      }

      const response = await fetch(url, init);
      const json = (await response.json()) as {
        error?: { message?: string; issues?: readonly ApiIssue[] };
      };
      if (!response.ok) {
        setError(json.error?.message ?? "Falha ao salvar");
        setIssues(json.error?.issues ?? []);
        return;
      }
      router.push(listPath);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-4 max-w-[720px]"
      onSubmit={(event) => {
        event.preventDefault();
        void save(false);
      }}
    >
      {schema.locales.length > 0 ? (
        <div className="flex items-center gap-2">
          <span
            className="text-[12px] font-mono uppercase tracking-wider"
            style={{ color: "var(--text-3)" }}
          >
            Locale
          </span>
          {schema.locales.map((candidate) => (
            <button
              key={candidate}
              type="button"
              onClick={() => void switchLocale(candidate)}
              className="px-2 h-7 rounded text-[12px] font-mono gradient-border"
              style={{
                background:
                  candidate === locale ? "var(--surface)" : "transparent",
                color: candidate === locale ? "var(--text)" : "var(--text-3)",
              }}
            >
              {candidate}
            </button>
          ))}
        </div>
      ) : null}

      {schema.isUpload ? (
        <div>
          <span
            className="block text-[12px] font-mono uppercase tracking-wider mb-1"
            style={{ color: "var(--text-3)" }}
          >
            Arquivo{isEdit ? " (deixe vazio para manter)" : " *"}
          </span>
          <input
            type="file"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="text-[13px]"
          />
          {typeof values.url === "string" ? (
            <p className="text-[12px] mt-1" style={{ color: "var(--text-3)" }}>
              Atual: {String(values.filename ?? values.url)}
            </p>
          ) : null}
        </div>
      ) : null}

      {schema.fields
        .filter((field) => !field.readOnly)
        .map((field) => (
          <FieldInput
            key={field.name}
            field={field}
            value={values[field.name]}
            onChange={(value) =>
              setValues((current) => ({ ...current, [field.name]: value }))
            }
          />
        ))}

      {schema.isAuth ? (
        <div>
          <span
            className="block text-[12px] font-mono uppercase tracking-wider mb-1"
            style={{ color: "var(--text-3)" }}
          >
            Senha{isEdit ? " (deixe vazio para manter)" : " *"}
          </span>
          <input
            type="password"
            className="w-full px-3 h-9 rounded-md text-[13.5px] gradient-border bg-transparent"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
          />
        </div>
      ) : null}

      {error ? (
        <div
          className="rounded-md p-3 text-[13px]"
          style={{ background: "var(--surface)", color: "#e5484d" }}
        >
          <p>{error}</p>
          <ul className="mt-1 list-disc pl-4">
            {issues.map((issue) => (
              <li key={`${issue.path}:${issue.message}`}>
                <span className="font-mono">{issue.path}</span>: {issue.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="px-4 h-9 rounded-md text-[13px] font-medium gradient-border card-hover"
          style={{ background: "var(--surface)", color: "var(--text)" }}
        >
          {saving ? "Salvando…" : "Salvar e publicar"}
        </button>
        {schema.hasDrafts ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void save(true)}
            className="px-4 h-9 rounded-md text-[13px] gradient-border"
            style={{ color: "var(--text-2)" }}
          >
            Salvar rascunho
          </button>
        ) : null}
      </div>
    </form>
  );
}
