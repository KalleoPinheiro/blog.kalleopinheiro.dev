"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { publishDraftAction } from "@/modules/curation/actions/curation.actions";

/** Admin publish control for an approved Draft (creates the Post, §2.5). */
export function DraftPublishActions({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function publish() {
    setError(null);
    startTransition(async () => {
      const result = await publishDraftAction(id);
      if (result.success) {
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={publish}
        className="text-[12.5px] font-mono disabled:opacity-60 self-start"
        style={{ color: "var(--accent-mint)" }}
      >
        publicar
      </button>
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
