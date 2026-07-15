"use client";

import { useEffect, useState } from "react";
import type { FormField } from "@/modules/cms/api/form-schema";

interface FieldInputProps {
  readonly field: FormField;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
}

const inputClass =
  "w-full px-3 h-9 rounded-md text-[13.5px] gradient-border bg-transparent";
const textareaClass =
  "w-full px-3 py-2 rounded-md text-[13.5px] gradient-border bg-transparent min-h-24 font-mono";

function Label({ field }: { readonly field: FormField }): React.ReactElement {
  return (
    <span
      className="block text-[12px] font-mono uppercase tracking-wider mb-1"
      style={{ color: "var(--text-3)" }}
    >
      {field.label}
      {field.required ? " *" : ""}
      {field.localized ? " · i18n" : ""}
    </span>
  );
}

/** Relationship/upload picker: options fetched from the related collection. */
function RelationshipInput({ field, value, onChange }: FieldInputProps) {
  const [options, setOptions] = useState<
    ReadonlyArray<{ id: string; label: string }>
  >([]);

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<void> {
      const response = await fetch(
        `/api/cms/${field.relationTo}?limit=100&depth=0`,
      );
      if (!response.ok) {
        return;
      }
      const json = (await response.json()) as {
        data?: { docs?: ReadonlyArray<Record<string, unknown>> };
      };
      if (cancelled || !json.data?.docs) {
        return;
      }
      setOptions(
        json.data.docs.map((doc) => ({
          id: String(doc.id),
          label: String(
            doc.title ?? doc.name ?? doc.filename ?? doc.email ?? doc.id,
          ),
        })),
      );
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [field.relationTo]);

  if (field.hasMany) {
    const selected = Array.isArray(value) ? value.map(String) : [];
    return (
      <select
        multiple
        className={`${textareaClass} min-h-20`}
        value={selected}
        onChange={(event) =>
          onChange(
            Array.from(event.target.selectedOptions).map(
              (option) => option.value,
            ),
          )
        }
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  return (
    <select
      className={inputClass}
      value={typeof value === "string" ? value : ""}
      onChange={(event) => onChange(event.target.value || undefined)}
    >
      <option value="">—</option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** Complex values (array/blocks/json/richText) edited as JSON (v1 do admin). */
function JsonInput({ value, onChange }: Omit<FieldInputProps, "field">) {
  const [text, setText] = useState(() =>
    value === undefined ? "" : JSON.stringify(value, null, 2),
  );
  const [invalid, setInvalid] = useState(false);

  return (
    <div>
      <textarea
        className={textareaClass}
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (next.trim() === "") {
            setInvalid(false);
            onChange(undefined);
            return;
          }
          try {
            onChange(JSON.parse(next));
            setInvalid(false);
          } catch {
            setInvalid(true);
          }
        }}
      />
      {invalid ? (
        <p
          className="text-[12px] mt-1"
          style={{ color: "var(--danger, #e5484d)" }}
        >
          JSON inválido — o valor anterior será mantido até corrigir.
        </p>
      ) : null}
    </div>
  );
}

function toDateTimeLocal(value: unknown): string {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    return "";
  }
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Renders the input for one form field (recursing into groups). */
export function FieldInput({ field, value, onChange }: FieldInputProps) {
  if (field.type === "checkbox") {
    return (
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="text-[13.5px]" style={{ color: "var(--text)" }}>
          {field.label}
        </span>
      </div>
    );
  }

  return (
    <div>
      <Label field={field} />
      {field.description ? (
        <p className="text-[12px] mb-1" style={{ color: "var(--text-3)" }}>
          {field.description}
        </p>
      ) : null}
      {renderControl(field, value, onChange)}
    </div>
  );
}

function renderControl(
  field: FormField,
  value: unknown,
  onChange: (value: unknown) => void,
): React.ReactElement {
  switch (field.type) {
    case "text":
    case "email":
      return (
        <input
          type={field.type === "email" ? "email" : "text"}
          className={inputClass}
          placeholder={field.placeholder}
          readOnly={field.readOnly}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value || undefined)}
        />
      );
    case "textarea":
      return (
        <textarea
          className={textareaClass}
          placeholder={field.placeholder}
          readOnly={field.readOnly}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value || undefined)}
        />
      );
    case "number":
      return (
        <input
          type="number"
          className={inputClass}
          readOnly={field.readOnly}
          value={typeof value === "number" ? value : ""}
          onChange={(event) =>
            onChange(
              event.target.value === ""
                ? undefined
                : Number(event.target.value),
            )
          }
        />
      );
    case "date":
      return (
        <input
          type="datetime-local"
          className={inputClass}
          value={toDateTimeLocal(value)}
          onChange={(event) =>
            onChange(
              event.target.value === ""
                ? undefined
                : new Date(event.target.value).toISOString(),
            )
          }
        />
      );
    case "select": {
      if (field.hasMany) {
        const selected = Array.isArray(value) ? value.map(String) : [];
        return (
          <select
            multiple
            className={`${textareaClass} min-h-20`}
            value={selected}
            onChange={(event) =>
              onChange(
                Array.from(event.target.selectedOptions).map(
                  (option) => option.value,
                ),
              )
            }
          >
            {(field.options ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        );
      }
      return (
        <select
          className={inputClass}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          <option value="">—</option>
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    }
    case "radio":
      return (
        <div className="flex gap-4">
          {(field.options ?? []).map((option) => (
            <label
              key={option.value}
              className="flex items-center gap-1 text-[13.5px]"
              style={{ color: "var(--text)" }}
            >
              <input
                type="radio"
                name={field.name}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
              />
              {option.label}
            </label>
          ))}
        </div>
      );
    case "relationship":
    case "upload":
      return (
        <RelationshipInput field={field} value={value} onChange={onChange} />
      );
    case "group": {
      const groupValue =
        typeof value === "object" && value !== null && !Array.isArray(value)
          ? (value as Record<string, unknown>)
          : {};
      return (
        <div
          className="rounded-md gradient-border p-3 flex flex-col gap-3"
          style={{ background: "var(--surface)" }}
        >
          {(field.fields ?? []).map((child) => (
            <FieldInput
              key={child.name}
              field={child}
              value={groupValue[child.name]}
              onChange={(childValue) =>
                onChange({ ...groupValue, [child.name]: childValue })
              }
            />
          ))}
        </div>
      );
    }
    // checkbox is rendered by FieldInput itself; JSON is the safe fallback.
    default:
      return <JsonInput value={value} onChange={onChange} />;
  }
}
