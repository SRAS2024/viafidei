"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import type { JanitorAction } from "@/lib/checklist";

interface Props {
  itemId: string;
  action: JanitorAction;
}

export function JanitorActions({ itemId, action }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (op: "accept" | "dismiss") => {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch(`/api/admin/checklist/janitor/${itemId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op, action }),
        });
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`${res.status}: ${text}`);
        }
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => run("accept")}
        className={action === "delete" ? "btn btn--danger" : "btn"}
      >
        {action === "delete" ? "Unpublish" : "Rebuild"}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => run("dismiss")}
        className="btn btn--quiet"
      >
        Dismiss
      </button>
      {error && (
        <p role="alert" className="text-[0.85rem] text-[color:var(--error-ink)]">
          Not saved. {error}
        </p>
      )}
    </div>
  );
}
