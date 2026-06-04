"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { adminDeletePost } from "@/modules/posts/actions/admin.actions";

export function DeletePostButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    if (!window.confirm("Excluir este post?")) {
      return;
    }
    startTransition(async () => {
      await adminDeletePost(id);
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={pending}
      className="text-[12.5px] font-mono disabled:opacity-60"
      style={{ color: "var(--accent-amber)" }}
    >
      {pending ? "…" : "excluir"}
    </button>
  );
}
