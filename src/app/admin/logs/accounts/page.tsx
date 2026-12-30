import Link from "next/link";
import { requireAdminPage } from "@/lib/admin/guard";
import { listRecentAuditLogs } from "@/lib/data/audit-log";
import { AdminSection } from "../../_sections/AdminSection";

export const metadata = { title: "Account actions" };
export const dynamic = "force-dynamic";

const ACCOUNT_ENTITY_TYPES = new Set(["User", "Profile", "Session"]);

export default async function AccountAuditLogPage() {
  await requireAdminPage("audit.read");
  const rows = await listRecentAuditLogs();
  // The audit-log table mixes account actions with content actions — for
  // the Accounts logs view we surface only the rows touching User /
  // Profile / Session, but render the full audit row for forensic
  // reference. Rows targeting other entities are shown under
  // /admin/logs/admin.
  const accountRows = rows.filter((r) => ACCOUNT_ENTITY_TYPES.has(r.entityType));

  return (
    <AdminSection
      title="Account actions"
      subtitle="Account audit log — sign-ups, profile changes, password resets, role changes, and other per-user actions."
    >
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <Link href="/admin/logs" className="vf-nav-link">
          All logs
        </Link>
        <Link href="/admin/logs/admin" className="vf-nav-link">
          Admin actions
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
              <th scope="col">Actor</th>
              <th scope="col">Action</th>
              <th scope="col">Entity</th>
              <th scope="col">IP</th>
            </tr>
          </thead>
          <tbody>
            {accountRows.length === 0 ? (
              <tr>
                <td colSpan={5}>No account audit records yet.</td>
              </tr>
            ) : (
              accountRows.map((r) => (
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
