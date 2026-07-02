"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { retryPublishSideEffectsAction } from "@/modules/curation/actions/curation.actions";

/** Admin control for a published Post with a pending side effect (Fase 5, B6/B7). */
export function RetrySideEffectsAction({ postId }: { postId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function retry() {
    setError(null);
    startTransition(async () => {
      const result = await retryPublishSideEffectsAction(postId);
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
        onClick={retry}
        className="text-[12.5px] font-mono disabled:opacity-60"
        style={{ color: "var(--accent-amber)" }}
      >
        retry side-effects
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
