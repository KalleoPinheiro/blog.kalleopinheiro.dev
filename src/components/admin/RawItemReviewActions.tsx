"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { discardRawItemAction } from "@/modules/curation/actions/curation.actions";

/** Admin control for a `new`/`queued` RawItem: discard it out of the pipeline. */
export function RawItemReviewActions({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function discard() {
    setError(null);
    startTransition(async () => {
      const result = await discardRawItemAction(id);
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
          onClick={discard}
          className="text-[12.5px] font-mono disabled:opacity-60"
          style={{ color: "var(--accent-amber)" }}
        >
          descartar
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
