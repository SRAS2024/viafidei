import Link from "next/link";
import { requireAdminPage } from "@/lib/admin/guard";
import { listRecentAuditLogs } from "@/lib/data/audit-log";
import { AdminSection } from "../../_sections/AdminSection";

export const metadata = { title: "Admin actions" };
export const dynamic = "force-dynamic";

const ACCOUNT_ENTITY_TYPES = new Set(["User", "Profile", "Session"]);

export default async function AdminActionsLogPage() {
  await requireAdminPage("audit.read");
  const rows = await listRecentAuditLogs();
  // Admin actions logs cover every row that is NOT a per-user account
  // action — content edits, settings, homepage edits, diagnostics
  // triggers, data-management toggles, etc.
  const adminRows = rows.filter((r) => !ACCOUNT_ENTITY_TYPES.has(r.entityType));

  return (
    <AdminSection
      title="Admin actions"
      subtitle="Admin actions — changes admins make across the site: homepage edits, content page edits, settings, diagnostics actions, data-management toggles."
    >
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <Link href="/admin/logs" className="vf-nav-link">
          All logs
        </Link>
        <Link href="/admin/logs/accounts" className="vf-nav-link">
          Account audit
        </Link>
        <Link href="/admin/logs/worker" className="vf-nav-link">
          Worker build log
        </Link>
      </div>

      <div className="admin__scroll" tabIndex={0} role="group" aria-label="Log table">
        <table className="admin__table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Admin</th>
              <th scope="col">Action</th>
              <th scope="col">Area</th>
              <th scope="col">IP</th>
            </tr>
          </thead>
          <tbody>
            {adminRows.length === 0 ? (
              <tr>
                <td colSpan={5}>No admin actions logged yet.</td>
              </tr>
            ) : (
              adminRows.map((r) => (
                <tr key={r.id}>
                  <td>{r.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td>{r.actorUsername ?? "—"}</td>
                  <td className="break-words">{r.action}</td>
                  <td className="break-words">
                    {r.entityType}:{r.entityId.slice(0, 16)}
                  </td>
                  <td>{r.ipAddress ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminSection>
  );
}
