import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";

export const metadata = { title: "Build queue" };
export const dynamic = "force-dynamic";

export default async function WorkerQueuePage() {
  await requireAdminPage("content.read");

  const jobs = await prisma.workerBuildJob.findMany({
    where: { status: { in: ["pending", "running", "retrying", "partial"] } },
    orderBy: [{ priority: "asc" }, { runAt: "asc" }],
    take: 200,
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
          <h1 className="admin__title">Build queue</h1>
          <p className="mt-1 text-ink-soft">
            {jobs.length} live build job(s). Failed jobs surface in{" "}
            <Link href="/admin/checklist/failed" className="underline text-ink">
              Failed builds
            </Link>
            .
          </p>
        </div>
        <Link className="text-sm text-ink underline" href="/admin/checklist">
          Back to Checklist
        </Link>
      </header>

      <div className="admin__scroll" tabIndex={0} role="group" aria-label="Build queue table">
        <table className="admin__table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Type</th>
              <th scope="col">Status</th>
              <th scope="col">Attempt</th>
              <th scope="col">Run at</th>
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
                  <span
                    className={`rounded px-2 py-0.5 text-[0.85rem] ${
                      job.status === "running"
                        ? "bg-blue-100 text-blue-800"
                        : job.status === "retrying"
                          ? "bg-amber-100 text-amber-800"
                          : job.status === "partial"
                            ? "bg-purple-100 text-purple-800"
                            : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {job.status}
                  </span>
                </td>
                <td>
                  {job.attempt}/{job.maxAttempts}
                </td>
                <td>{job.runAt.toISOString()}</td>
                <td className="text-[color:var(--error-ink)]">{job.errorMessage ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
