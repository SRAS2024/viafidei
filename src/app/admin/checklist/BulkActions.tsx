"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

interface Props {
  verifyCount: number;
}

interface BulkResult {
  attempted: number;
  succeeded: number;
  failed: number;
  errors: string[];
}

export function BulkActions({ verifyCount }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{ kind: string; result: BulkResult } | null>(null);

  const call = (kind: string, url: string, body: object = {}) => {
    setError(null);
    setLastResult(null);
    startTransition(async () => {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`${res.status}: ${text}`);
        }
        const data = (await res.json()) as BulkResult;
        setLastResult({ kind, result: data });
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  };

  return (
    <section className="rounded border border-ink/15 bg-paper p-4">
      <h2 className="font-display text-lg text-ink">Bulk source curation</h2>
      <p className="mt-1 text-[0.85rem] text-ink-soft">
        These actions curate checklist sources — they mark rows, they do not run worker computation.
        Building, QA, and publishing are handled autonomously by the Admin Worker, which runs on the
        operator&apos;s MacBook under the native Via Fidei application; its{" "}
        <Link className="text-ink underline" href="/admin/logs/worker">
          logs
        </Link>{" "}
        stay readable here.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => call("verify-all", "/api/admin/checklist/bulk/verify-all")}
          className="btn"
        >
          Verify all
          <span className="ml-2 text-[0.85rem]">{verifyCount}</span>
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            const reason = window.prompt(
              "Reject every DISCOVERED item. Reason?",
              "Bulk reject from dashboard",
            );
            if (!reason) return;
            call("reject-discovered", "/api/admin/checklist/bulk/reject-all", {
              approvalStatus: "DISCOVERED",
              reason,
            });
          }}
          className="btn btn--danger"
        >
          Reject all discovered
        </button>
      </div>

      {error && (
        <p role="alert" className="admin__notice admin__error mt-3">
          {error}
        </p>
      )}
      {lastResult && (
        <p role="status" className="admin__notice mt-3">
          <span className="font-medium">{lastResult.kind}</span>: attempted{" "}
          {lastResult.result.attempted}, succeeded {lastResult.result.succeeded}, failed{" "}
          {lastResult.result.failed}.
          {lastResult.result.errors.length > 0 && (
            <>
              <br />
              <span className="text-[0.85rem]">
                {lastResult.result.errors.slice(0, 3).join("; ")}
              </span>
            </>
          )}
        </p>
      )}
    </section>
  );
}
