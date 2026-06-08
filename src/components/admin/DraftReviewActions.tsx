"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { AdminActionResult } from "@/modules/curation/actions/curation.actions";
import {
  approveDraftAction,
  requestDraftEditAction,
} from "@/modules/curation/actions/curation.actions";

/** Admin review controls for a pending Draft (approve / request edit). */
export function DraftReviewActions({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<AdminActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.success) {
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => approveDraftAction(id))}
          className="text-[12.5px] font-mono disabled:opacity-60"
          style={{ color: "var(--accent-mint)" }}
        >
          aprovar
        </button>
      </div>
      <div className="flex items-center gap-2">
        <textarea
          aria-label="Notas da edição"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Notas da edição"
          rows={2}
          className="flex-1 text-[12.5px] rounded-md p-2 gradient-border"
          style={{ background: "var(--surface)", color: "var(--text)" }}
        />
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => requestDraftEditAction(id, notes))}
          className="text-[12.5px] font-mono disabled:opacity-60"
          style={{ color: "var(--text-2)" }}
        >
          pedir edição
        </button>
      </div>
      {error ? (
        <p
          role="alert"
          className="text-[12px]"
          style={{ color: "var(--accent-amber)" }}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
