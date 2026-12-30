import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";
import { FilterChips } from "@/components/ui";

export const metadata = { title: "Published" };
export const dynamic = "force-dynamic";

export default async function PublishedItems({
  searchParams,
}: {
  searchParams: Promise<{ contentType?: string }>;
}) {
  await requireAdminPage("content.read");

  const { contentType } = await searchParams;

  // Counts per content type for the filter chips (every type the worker has
  // published), plus the grand total — so the console manages content for ALL
  // content types, filterable to each one.
  const grouped = await prisma.publishedContent.groupBy({
    by: ["contentType"],
    where: { isPublished: true },
    _count: { _all: true },
  });
  const byType = grouped
    .map((g) => ({ type: g.contentType, count: g._count._all }))
    .sort((a, b) => a.type.localeCompare(b.type));
  const total = byType.reduce((sum, t) => sum + t.count, 0);
  // Validate the requested type against what actually exists (keeps the typed
  // enum for the query); unknown/absent means "all".
  const activeType = byType.find((t) => t.type === contentType)?.type;
  const active = activeType ?? "all";

  const items = await prisma.publishedContent.findMany({
    where: { isPublished: true, ...(activeType ? { contentType: activeType } : {}) },
    orderBy: [{ contentType: "asc" }, { title: "asc" }],
    take: 500,
  });

  return (
    <div className="space-y-6">
      <header className="admin__page-head">
        <div>
          <h1 className="admin__title">Published</h1>
          <p className="mt-1 text-ink-soft">
            {items.length} live item(s)
            {active !== "all" ? ` of type ${active}` : ` across ${byType.length} content types`}.
            Click an item to view, unpublish, or rebuild.
          </p>
        </div>
        <Link className="text-sm text-ink underline" href="/admin/checklist">
          Back to Checklist
        </Link>
      </header>

      {/* Filter the management view by content type — every type the worker
          publishes appears here with its live count. */}
      <FilterChips
        ariaLabel="Filter published content by type"
        activeKey={active}
        items={[
          { key: "all", label: "All", count: total, href: "/admin/checklist/published" },
          ...byType.map((t) => ({
            key: t.type,
            label: t.type,
            count: t.count,
            href: `/admin/checklist/published?contentType=${t.type}`,
          })),
        ]}
      />

      {items.length === 0 ? (
        <p className="rounded border border-ink/15 bg-paper px-4 py-6 text-center text-ink-soft">
          No published content for this type yet.
        </p>
      ) : (
        <div className="admin__scroll">
          <table className="admin__table">
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">Type</th>
                <th scope="col">Authority</th>
                <th scope="col">Version</th>
                <th scope="col">Published at</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link
                      href={`/admin/checklist/item/${item.checklistItemId}`}
                      className="underline text-ink"
                    >
                      {item.title}
                    </Link>
                    <div className="text-[0.85rem] text-ink-soft">{item.slug}</div>
                  </td>
                  <td>{item.contentType}</td>
                  <td>{item.authorityLevel}</td>
                  <td>v{item.version}</td>
                  <td>{item.publishedAt?.toISOString() ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
