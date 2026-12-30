import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";
import type { ChecklistApprovalStatus } from "@prisma/client";

export const metadata = { title: "Discovered items" };
export const dynamic = "force-dynamic";

export default async function DiscoveredItems({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdminPage("content.read");

  const { status } = await searchParams;
  const filterStatus = ((status as ChecklistApprovalStatus) ??
    "DISCOVERED") as ChecklistApprovalStatus;

  const items = await prisma.checklistItem.findMany({
    where: { approvalStatus: filterStatus },
    orderBy: [{ priority: "asc" }, { canonicalName: "asc" }],
    take: 200,
    include: {
      citations: {
        select: {
          id: true,
          sourceUrl: true,
          sourceHost: true,
          authorityLevel: true,
          validated: true,
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <header className="admin__page-head">
        <div>
          <h1 className="admin__title">{filterStatus.replace(/_/g, " ").toLowerCase()} items</h1>
          <p className="mt-1 text-ink-soft">
            {items.length} item(s). Add citations and promote items to source_verified, then approve
            for build.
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
              <th scope="col">Priority</th>
              <th scope="col">Citations</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <div className="font-medium text-ink">{item.canonicalName}</div>
                  <div className="text-[0.85rem] text-ink-soft">{item.canonicalSlug}</div>
                  {item.needsHumanReview && (
                    <div className="mt-1 inline-block rounded bg-purple-100 px-2 py-0.5 text-[0.85rem] text-purple-800">
                      needs review
                    </div>
                  )}
                </td>
                <td>{item.contentType}</td>
                <td>{item.priority}</td>
                <td>
                  {item.citations.length === 0 ? (
                    <span className="text-[color:var(--error-ink)]">none</span>
                  ) : (
                    <ul className="space-y-0.5 text-[0.85rem]">
                      {item.citations.map((c) => (
                        <li key={c.id}>
                          <span
                            className={`mr-1 rounded px-1 py-0.5 text-[0.85rem] ${
                              c.validated
                                ? "bg-green-100 text-green-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {c.authorityLevel}
                          </span>
                          {c.sourceHost}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
                <td>
                  <Link className="text-ink underline" href={`/admin/checklist/item/${item.id}`}>
                    manage
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
