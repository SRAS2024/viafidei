import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";
import { AdminSection } from "../_sections/AdminSection";

export const metadata = { title: "Search index" };
export const dynamic = "force-dynamic";

export default async function AdminSearchPanel() {
  await requireAdminPage("content.read");

  const [total, byType] = await Promise.all([
    prisma.publishedContent.count({ where: { isPublished: true } }),
    prisma.publishedContent.groupBy({
      by: ["contentType"],
      where: { isPublished: true },
      _count: true,
    }),
  ]);

  return (
    <AdminSection title="Search index">
      <div className="space-y-4">
        <p className="text-ink-soft">
          Public search reads directly from the{" "}
          <code className="px-1 rounded bg-ink/5">PublishedContent</code> table using Postgres
          case-insensitive contains queries on title and slug. No external index; the site stays
          consistent with the published store.
        </p>
        <div className="rounded border border-ink/15 bg-paper p-4">
          <p className="text-sm">
            <span className="font-medium text-ink">{total}</span> indexed published items.
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-1 text-sm md:grid-cols-3">
            {byType.map((row) => (
              <li key={row.contentType} className="flex justify-between">
                <span className="text-ink-soft">{row.contentType}</span>
                <span className="font-semibold text-ink">{row._count}</span>
              </li>
            ))}
          </ul>
        </div>
        <Link href="/search" className="text-sm text-ink underline">
          Try the public search
        </Link>
      </div>
    </AdminSection>
  );
}
