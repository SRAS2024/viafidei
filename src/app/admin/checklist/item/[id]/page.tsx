import { notFound } from "next/navigation";
import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";
import { ItemActionsClient } from "./ItemActionsClient";

export const metadata = { title: "Checklist item" };
export const dynamic = "force-dynamic";

export default async function ChecklistItemDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage("content.read");

  const { id } = await params;
  const item = await prisma.checklistItem.findUnique({
    where: { id },
    include: {
      citations: {
        orderBy: { authorityLevel: "asc" },
      },
      buildJobs: {
        orderBy: { attempt: "desc" },
        take: 5,
      },
    },
  });
  if (!item) notFound();

  const published = await prisma.publishedContent.findUnique({
    where: { checklistItemId: id },
  });

  return (
    <div className="space-y-8">
      <header className="admin__page-head">
        <Link className="text-sm text-ink underline" href="/admin/checklist">
          Back to Checklist
        </Link>
        <h1 className="admin__title">{item.canonicalName}</h1>
        <p className="mt-1 text-ink-soft">
          {item.contentType} · slug:{" "}
          <code className="px-1 py-0.5 bg-ink/5 rounded">{item.canonicalSlug}</code>
        </p>
        <p className="mt-2">
          <span
            className={`rounded px-2 py-1 text-[0.85rem] ${
              item.approvalStatus === "PUBLISHED"
                ? "bg-green-100 text-green-800"
                : item.approvalStatus === "REJECTED"
                  ? "bg-rose-100 text-rose-800"
                  : "bg-indigo-100 text-indigo-800"
            }`}
          >
            {item.approvalStatus}
          </span>
          {item.needsHumanReview && (
            <span className="ml-2 rounded bg-purple-100 px-2 py-1 text-[0.85rem] text-purple-800">
              needs human review
            </span>
          )}
        </p>
        {item.humanReviewReason && (
          <p className="mt-2 rounded border border-purple-200 bg-purple-50 px-3 py-2 text-sm text-purple-900">
            Review reason: {item.humanReviewReason}
          </p>
        )}
      </header>

      <ItemActionsClient itemId={item.id} status={item.approvalStatus} />

      <section>
        <h2>Citations</h2>
        {item.citations.length === 0 ? (
          <p className="mt-2 text-sm text-[color:var(--error-ink)]">
            No citations yet. Add at least one before approving for build.
          </p>
        ) : (
          <div className="admin__scroll" tabIndex={0} role="group" aria-label="Citations table">
            <table className="admin__table">
              <thead>
                <tr>
                  <th scope="col">URL</th>
                  <th scope="col">Authority</th>
                  <th scope="col">Validated</th>
                </tr>
              </thead>
              <tbody>
                {item.citations.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <a className="text-ink underline break-all" href={c.sourceUrl}>
                        {c.sourceUrl}
                      </a>
                    </td>
                    <td>{c.authorityLevel}</td>
                    <td>{c.validated ? "✓" : "pending"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2>Build jobs</h2>
        {item.buildJobs.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">No build jobs yet.</p>
        ) : (
          <div className="admin__scroll" tabIndex={0} role="group" aria-label="Build jobs table">
            <table className="admin__table">
              <thead>
                <tr>
                  <th scope="col">Attempt</th>
                  <th scope="col">Status</th>
                  <th scope="col">Confidence</th>
                  <th scope="col">Error</th>
                </tr>
              </thead>
              <tbody>
                {item.buildJobs.map((job) => (
                  <tr key={job.id}>
                    <td>
                      {job.attempt}/{job.maxAttempts}
                    </td>
                    <td>{job.status}</td>
                    <td>{job.confidence?.toFixed(2) ?? "—"}</td>
                    <td className="text-[color:var(--error-ink)]">{job.errorMessage ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {published && (
        <section>
          <h2>Published payload</h2>
          <pre className="mt-3 max-h-96 overflow-auto rounded border border-ink/15 bg-ink/5 p-3 text-[0.85rem]">
            {JSON.stringify(published.payload, null, 2)}
          </pre>
        </section>
      )}
    </div>
  );
}
