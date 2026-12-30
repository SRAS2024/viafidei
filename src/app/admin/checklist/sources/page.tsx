import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";
import { AUTHORITY_SOURCES } from "@/lib/checklist";

export const metadata = { title: "Sources" };
export const dynamic = "force-dynamic";

export default async function AuthoritySources() {
  await requireAdminPage("content.read");

  const stored = await prisma.authoritySource.findMany({
    orderBy: [{ authorityLevel: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <header className="admin__page-head">
        <div>
          <h1 className="admin__title">Sources</h1>
          <p className="mt-1 text-ink-soft">
            {stored.length} approved Catholic sources. The worker physically refuses to fetch any
            URL whose host is not in this registry.
          </p>
        </div>
        <Link className="text-sm text-ink underline" href="/admin/checklist">
          Back to Checklist
        </Link>
      </header>

      <p className="text-[0.85rem] text-ink-soft">
        Bootstrapped list ({AUTHORITY_SOURCES.length} entries) lives in{" "}
        <code className="px-1 py-0.5 bg-ink/5 rounded">
          src/lib/checklist/sources/authority-registry.ts
        </code>
        . Run <code className="px-1 py-0.5 bg-ink/5 rounded">npm run seed:checklist</code> to sync.
      </p>

      <div className="admin__scroll" tabIndex={0} role="group" aria-label="Sources table">
        <table className="admin__table">
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">Host</th>
              <th scope="col">Authority</th>
              <th scope="col">Active</th>
              <th scope="col">Content types</th>
            </tr>
          </thead>
          <tbody>
            {stored.map((src) => (
              <tr key={src.id}>
                <td>
                  <div className="font-medium text-ink">{src.name}</div>
                  {src.description && (
                    <div className="text-[0.85rem] text-ink-soft">{src.description}</div>
                  )}
                </td>
                <td>{src.host}</td>
                <td>
                  <span className="rounded bg-indigo-100 px-2 py-0.5 text-[0.85rem] text-indigo-800">
                    {src.authorityLevel}
                  </span>
                </td>
                <td>{src.isActive ? "✓" : "—"}</td>
                <td>{src.contentTypes.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
