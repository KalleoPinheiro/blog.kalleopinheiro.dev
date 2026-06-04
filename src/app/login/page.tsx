"use client";

import { useActionState } from "react";
import {
  type LoginState,
  loginAction,
} from "@/modules/auth/actions/auth.actions";

const initialState: LoginState = {};

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(
    loginAction,
    initialState,
  );

  return (
    <main className="max-w-[420px] mx-auto px-6 py-24">
      <h1
        className="font-display font-semibold text-[28px] mb-2"
        style={{ color: "var(--text)" }}
      >
        Entrar
      </h1>
      <p className="text-[14px] mb-8" style={{ color: "var(--text-2)" }}>
        Acesse o painel para gerenciar os posts.
      </p>

      <form action={formAction} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span
            className="text-[12.5px] font-mono"
            style={{ color: "var(--text-2)" }}
          >
            E-mail
          </span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className="h-10 px-3 rounded-md text-[14px] gradient-border outline-none"
            style={{ background: "var(--surface)", color: "var(--text)" }}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span
            className="text-[12.5px] font-mono"
            style={{ color: "var(--text-2)" }}
          >
            Senha
          </span>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="h-10 px-3 rounded-md text-[14px] gradient-border outline-none"
            style={{ background: "var(--surface)", color: "var(--text)" }}
          />
        </label>

        {state.error ? (
          <p
            className="text-[13px]"
            style={{ color: "var(--accent-amber)" }}
            role="alert"
          >
            {state.error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="h-10 rounded-md text-[14px] font-medium gradient-border card-hover disabled:opacity-60"
          style={{ background: "var(--surface)", color: "var(--text)" }}
        >
          {pending ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}
