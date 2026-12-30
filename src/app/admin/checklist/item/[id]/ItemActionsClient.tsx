"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import type { ChecklistApprovalStatus } from "@prisma/client";

interface Props {
  itemId: string;
  status: ChecklistApprovalStatus;
}

// Source-curation actions only. There is intentionally NO manual "publish"
// control here: publishing is autonomous and flows solely through the Admin
// Worker's Publish Orchestrator (full strict-QA + ten-dimension quality gate).
// The legacy bypass-QA publish route was removed with the pre-worker engine —
// admins approve/verify/reject sources and the worker builds + publishes.

async function postAction(itemId: string, action: string, body: Record<string, unknown> = {}) {
  const res = await fetch(`/api/admin/checklist/${itemId}/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json();
}

export function ItemActionsClient({ itemId, status }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [citationUrl, setCitationUrl] = useState("");

  const run = (action: string, body: Record<string, unknown> = {}) => {
    setError(null);
    startTransition(async () => {
      try {
        await postAction(itemId, action, body);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  };

  return (
    <section className="rounded border border-ink/15 bg-paper p-4">
      <h2>Actions</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn--quiet"
          disabled={pending || (status !== "DISCOVERED" && status !== "SOURCE_VERIFIED")}
          onClick={() => run("verify-sources")}
        >
          Mark source verified
        </button>
        <button
          type="button"
          className="btn"
          disabled={pending || status !== "SOURCE_VERIFIED"}
          onClick={() => run("approve")}
        >
          Approve for build
        </button>
        <button
          type="button"
          className="btn btn--quiet"
          disabled={pending}
          onClick={() => run("rebuild")}
        >
          Rebuild
        </button>
        <button
          type="button"
          className="btn btn--quiet"
          disabled={pending || status !== "PUBLISHED"}
          onClick={() => run("unpublish")}
        >
          Unpublish
        </button>
        <button
          type="button"
          className="btn btn--danger"
          disabled={pending}
          onClick={() => {
            const reason = window.prompt("Reject reason?");
            if (!reason) return;
            run("reject", { reason });
          }}
        >
          Reject
        </button>
      </div>

      <div className="mt-4 flex gap-2 items-end">
        <label className="flex-1 text-sm">
          <span className="block text-[0.85rem] text-ink-soft">Add citation URL</span>
          <input
            type="url"
            className="field"
            placeholder="https://www.vatican.va/..."
            value={citationUrl}
            onChange={(e) => setCitationUrl(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="btn"
          disabled={pending || !citationUrl}
          onClick={() => {
            run("add-citation", { sourceUrl: citationUrl });
            setCitationUrl("");
          }}
        >
          Add
        </button>
      </div>

      {error && (
        <p role="alert" className="admin__notice admin__error mt-3">
          {error}
        </p>
      )}
    </section>
  );
}
