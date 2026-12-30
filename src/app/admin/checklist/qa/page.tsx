import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";

export const metadata = { title: "QA results" };
export const dynamic = "force-dynamic";

export default async function QADashboard({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  await requireAdminPage("content.read");

  const { filter } = await searchParams;

  const reports = await prisma.adminWorkerStrictQAResult.findMany({
    where: filter === "review" ? { status: "NEEDS_REPAIR" } : {},
    orderBy: [{ finalScore: "asc" }, { createdAt: "desc" }],
    take: 100,
  });

  return (
    <div className="space-y-6">
      <header className="admin__page-head">
        <div>
          <h1 className="admin__title">QA results</h1>
          <p className="mt-1 text-ink-soft">
            {reports.length} result(s) from the STRICT_QA stage. Sorted by final score.
          </p>
        </div>
        <Link className="text-sm text-ink underline" href="/admin/checklist">
          Back to Checklist
        </Link>
      </header>

      <div className="admin__scroll" tabIndex={0} role="group" aria-label="QA results table">
        <table className="admin__table">
          <thead>
            <tr>
              <th scope="col">Type</th>
              <th scope="col">Score</th>
              <th scope="col">Status</th>
              <th scope="col">Blocking reasons</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((report) => (
              <tr key={report.id}>
                <td>{report.contentType}</td>
                <td>
                  <span
                    className={`rounded px-2 py-0.5 text-[0.85rem] ${
                      report.finalScore >= 0.8
                        ? "bg-green-100 text-green-800"
                        : report.finalScore >= 0.6
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {report.finalScore.toFixed(2)}
                  </span>
                </td>
                <td>
                  {report.status}
                  {report.status === "NEEDS_REPAIR" && (
                    <span className="ml-2 inline-block rounded bg-purple-100 px-2 py-0.5 text-[0.85rem] text-purple-800">
                      needs repair
                    </span>
                  )}
                </td>
                <td className="text-[color:var(--error-ink)] max-w-md">
                  {report.blockingReasons.slice(0, 3).join("; ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
