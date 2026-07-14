"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { GlobalFormSchema } from "@/modules/cms/api/form-schema";
import { FieldInput } from "./FieldInput";

interface GlobalFormProps {
  readonly schema: GlobalFormSchema;
  readonly initialData?: Readonly<Record<string, unknown>>;
}

/** Config-driven editor for a Global (singleton document). */
export function GlobalForm({ schema, initialData }: GlobalFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>({
    ...initialData,
  });
  const [locale, setLocale] = useState(schema.defaultLocale);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function switchLocale(next: string): Promise<void> {
    setLocale(next);
    const response = await fetch(
      `/api/cms/globals/${schema.slug}?locale=${next}&depth=0`,
    );
    if (response.ok) {
      const json = (await response.json()) as {
        data?: Record<string, unknown>;
      };
      setValues({ ...json.data });
    }
  }

  async function save(): Promise<void> {
    setSaving(true);
    setMessage(null);
    try {
      const payload: Record<string, unknown> = {};
      for (const field of schema.fields) {
        if (values[field.name] !== undefined) {
          payload[field.name] = values[field.name];
        }
      }
      const query = locale ? `?locale=${locale}` : "";
      const response = await fetch(`/api/cms/globals/${schema.slug}${query}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await response.json()) as {
        error?: { message?: string };
      };
      if (!response.ok) {
        setMessage(json.error?.message ?? "Falha ao salvar");
        return;
      }
      setMessage("Salvo!");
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
        void save();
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

      {schema.fields.map((field) => (
        <FieldInput
          key={field.name}
          field={field}
          value={values[field.name]}
          onChange={(value) =>
            setValues((current) => ({ ...current, [field.name]: value }))
          }
        />
      ))}

      {message ? (
        <p className="text-[13px]" style={{ color: "var(--text-2)" }}>
          {message}
        </p>
      ) : null}

      <div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 h-9 rounded-md text-[13px] font-medium gradient-border card-hover"
          style={{ background: "var(--surface)", color: "var(--text)" }}
        >
          {saving ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </form>
  );
}
