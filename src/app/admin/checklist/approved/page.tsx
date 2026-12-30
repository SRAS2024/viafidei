import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";

export const metadata = { title: "Approved for build" };
export const dynamic = "force-dynamic";

export default async function ApprovedForBuild() {
  await requireAdminPage("content.read");

  const items = await prisma.checklistItem.findMany({
    where: { approvalStatus: "APPROVED_FOR_BUILD" },
    orderBy: [{ priority: "asc" }, { canonicalName: "asc" }],
    take: 200,
    include: {
      buildJobs: {
        orderBy: { attempt: "desc" },
        take: 1,
        select: { status: true, attempt: true, maxAttempts: true, errorMessage: true },
      },
      citations: { select: { id: true } },
    },
  });

  return (
    <div className="space-y-6">
      <header className="admin__page-head">
        <div>
          <h1 className="admin__title">Approved for build</h1>
          <p className="mt-1 text-ink-soft">
            {items.length} item(s) waiting for the worker. The worker drains in priority order.
          </p>
        </div>
        <Link className="text-sm text-ink underline" href="/admin/checklist">
          Back to Checklist
        </Link>
      </header>

      <div className="admin__scroll">
        <table className="admin__table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Type</th>
              <th scope="col">Citations</th>
              <th scope="col">Last attempt</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const last = item.buildJobs[0];
              return (
                <tr key={item.id}>
                  <td>
                    <Link
                      href={`/admin/checklist/item/${item.id}`}
                      className="font-medium text-ink underline"
                    >
                      {item.canonicalName}
                    </Link>
                    <div className="text-[0.85rem] text-ink-soft">{item.canonicalSlug}</div>
                  </td>
                  <td>{item.contentType}</td>
                  <td>{item.citations.length}</td>
                  <td>
                    {last ? `${last.status} (attempt ${last.attempt}/${last.maxAttempts})` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
