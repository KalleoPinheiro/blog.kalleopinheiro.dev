"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface DeleteDocumentButtonProps {
  readonly collection: string;
  readonly documentId: string;
}

/** Two-step (confirm) delete via the CMS REST API. */
export function DeleteDocumentButton({
  collection,
  documentId,
}: DeleteDocumentButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove(): Promise<void> {
    setBusy(true);
    try {
      const response = await fetch(`/api/cms/${collection}/${documentId}`, {
        method: "DELETE",
      });
      if (response.ok) {
        router.push(`/admin/cms/collections/${collection}`);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="px-3 h-8 rounded-md text-[12.5px] gradient-border"
        style={{ color: "#e5484d" }}
      >
        Excluir
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => void remove()}
        className="px-3 h-8 rounded-md text-[12.5px] font-medium"
        style={{ background: "#e5484d", color: "white" }}
      >
        {busy ? "Excluindo…" : "Confirmar exclusão"}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="px-3 h-8 rounded-md text-[12.5px] gradient-border"
        style={{ color: "var(--text-2)" }}
      >
        Cancelar
      </button>
    </span>
  );
}
