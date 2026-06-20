"use server";

import { redirect } from "next/navigation";
import { getLoginAttemptRepository } from "../data/login-attempt.repository";
import { getUserRepository } from "../data/user.repository";
import type { PublicUser } from "../domain/auth.types";
import { authenticateWithThrottle } from "../services/auth-service";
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
  const result = await authenticateWithThrottle(
    { email: formData.get("email"), password: formData.get("password") },
    getUserRepository(),
    getLoginAttemptRepository(),
  );
  if (!result.ok) {
    return {
      error:
        result.reason === "rate_limited"
          ? "Muitas tentativas de login. Aguarde alguns minutos e tente novamente."
          : "Credenciais inválidas",
    };
  }
  await setSessionCookie(result.claims);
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
