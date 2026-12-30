import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";
import { scanForJanitorFindings, filterByAction } from "@/lib/checklist";
import { JanitorActions } from "../JanitorActions";

export const metadata = { title: "Suggested edits" };
export const dynamic = "force-dynamic";

export default async function JanitorEditsPage() {
  await requireAdminPage("content.read");

  const findings = filterByAction(await scanForJanitorFindings(prisma), "edit");

  return (
    <div className="space-y-6">
      <header className="admin__page-head">
        <div>
          <h1 className="admin__title">Suggested edits</h1>
          <p className="mt-1 text-ink-soft">
            {findings.length} published item(s) the worker recommends rebuilding.
          </p>
        </div>
        <div className="space-x-4 text-sm">
          <Link className="text-ink underline" href="/admin/checklist/janitor/deletes">
            view deletes
          </Link>
          <Link className="text-ink underline" href="/admin/checklist">
            Back to Checklist
          </Link>
        </div>
      </header>

      <div className="admin__scroll" tabIndex={0} role="group" aria-label="Suggested edits table">
        <table className="admin__table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Type</th>
              <th scope="col">Severity</th>
              <th scope="col">Reason</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {findings.length === 0 ? (
              <tr>
                <td colSpan={5}>Nothing to edit — the janitor is happy.</td>
              </tr>
            ) : (
              findings.map((f) => (
                <tr key={f.checklistItemId}>
                  <td>
                    <Link
                      href={`/admin/checklist/item/${f.checklistItemId}`}
                      className="underline text-ink"
                    >
                      {f.title}
                    </Link>
                    <div className="text-[0.85rem] text-ink-soft">{f.slug}</div>
                  </td>
                  <td>{f.contentType}</td>
                  <td>
                    <span
                      className={`rounded px-2 py-0.5 text-[0.85rem] ${
                        f.severity === "high"
                          ? "bg-rose-100 text-rose-800"
                          : f.severity === "medium"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {f.severity}
                    </span>
                  </td>
                  <td className="max-w-md">
                    <div className="font-medium text-ink">{f.reason}</div>
                    {f.details.length > 0 && (
                      <div className="mt-0.5">{f.details.slice(0, 2).join("; ")}</div>
                    )}
                    {f.lastQaScore != null && (
                      <div className="mt-0.5">QA score: {f.lastQaScore.toFixed(2)}</div>
                    )}
                  </td>
                  <td>
                    <JanitorActions itemId={f.checklistItemId} action="edit" />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
