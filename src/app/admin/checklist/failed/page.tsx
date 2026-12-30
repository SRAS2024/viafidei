import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";

export const metadata = { title: "Failed builds" };
export const dynamic = "force-dynamic";

export default async function FailedBuilds() {
  await requireAdminPage("content.read");

  const jobs = await prisma.workerBuildJob.findMany({
    where: { status: "failed" },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: {
      checklistItem: {
        select: { canonicalName: true, contentType: true, canonicalSlug: true },
      },
    },
  });

  return (
    <div className="space-y-6">
      <header className="admin__page-head">
        <div>
          <h1 className="admin__title">Failed builds</h1>
          <p className="mt-1 text-ink-soft">
            {jobs.length} build job(s) exhausted their retries. Inspect the error and retry
            manually, or correct the citation/source list before re-approving.
          </p>
        </div>
        <Link className="text-sm text-ink underline" href="/admin/checklist">
          Back to Checklist
        </Link>
      </header>

      <div className="admin__scroll" tabIndex={0} role="group" aria-label="Failed builds table">
        <table className="admin__table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Type</th>
              <th scope="col">Attempts</th>
              <th scope="col">Error</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr key={job.id}>
                <td>
                  <Link
                    href={`/admin/checklist/item/${job.checklistItemId}`}
                    className="underline text-ink"
                  >
                    {job.checklistItem.canonicalName}
                  </Link>
                  <div className="text-[0.85rem] text-ink-soft">
                    {job.checklistItem.canonicalSlug}
                  </div>
                </td>
                <td>{job.checklistItem.contentType}</td>
                <td>
                  {job.attempt}/{job.maxAttempts}
                </td>
                <td className="text-[color:var(--error-ink)] max-w-md break-words">
                  {job.errorMessage ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
