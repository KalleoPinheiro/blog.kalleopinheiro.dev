import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { EnableNotifications } from "@/components/admin/EnableNotifications";
import {
  getCurrentUser,
  logoutAction,
} from "@/modules/auth/actions/auth.actions";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    redirect("/login");
  }

  return (
    <div className="max-w-[1100px] mx-auto px-6 py-10">
      <header className="flex items-center justify-between mb-10">
        <div className="flex items-center gap-4">
          <Link
            href="/admin"
            className="font-display font-semibold text-[18px]"
            style={{ color: "var(--text)" }}
          >
            Painel
          </Link>
          <Link
            href="/admin/curation"
            className="text-[12.5px] font-mono"
            style={{ color: "var(--text-2)" }}
          >
            curadoria
          </Link>
          <Link
            href="/admin/cms"
            className="text-[12.5px] font-mono"
            style={{ color: "var(--text-2)" }}
          >
            cms
          </Link>
          <Link
            href="/"
            className="text-[12.5px] font-mono"
            style={{ color: "var(--text-2)" }}
          >
            ver site
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <EnableNotifications />
          <span
            className="text-[12.5px] font-mono"
            style={{ color: "var(--text-3)" }}
          >
            {user.name}
          </span>
          <form action={logoutAction}>
            <button
              type="submit"
              className="px-3 h-8 rounded-md text-[12px] gradient-border card-hover"
              style={{ background: "var(--surface)", color: "var(--text-2)" }}
            >
              Sair
            </button>
          </form>
        </div>
      </header>
      {children}
    </div>
  );
}
