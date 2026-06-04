"use server";

import { redirect } from "next/navigation";
import { getUserRepository } from "../data/user.repository";
import type { PublicUser } from "../domain/auth.types";
import { authenticate } from "../services/auth-service";
import {
  clearSession,
  readSession,
  setSessionCookie,
} from "../services/session";

export interface LoginState {
  error?: string;
}

/** Server Action for the login form (useActionState signature). */
export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const claims = await authenticate(
    { email: formData.get("email"), password: formData.get("password") },
    getUserRepository(),
  );
  if (!claims) {
    return { error: "Credenciais inválidas" };
  }
  await setSessionCookie(claims);
  redirect("/admin");
}

/** Clears the session and returns to login. */
export async function logoutAction(): Promise<void> {
  await clearSession();
  redirect("/login");
}

/** Returns the current authenticated user (without secrets), or null. */
export async function getCurrentUser(): Promise<PublicUser | null> {
  const claims = await readSession();
  if (!claims) {
    return null;
  }
  return {
    id: claims.sub,
    email: claims.email,
    name: claims.name,
    role: claims.role,
  };
}
