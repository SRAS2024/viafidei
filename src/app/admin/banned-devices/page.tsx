import { requireAdminPage } from "@/lib/admin/guard";
import { listBannedDevicesWithDetail } from "@/lib/security/security-event-store";
import { AdminSection } from "../_sections/AdminSection";

export const metadata = { title: "Banned devices" };
export const dynamic = "force-dynamic";

/**
 * Read-only banned-devices admin page. By design there is NO unban
 * button or admin action of any kind that removes a row from the
 * BannedDevice table — bans are permanent. Re-instating a banned
 * device would require a direct database INSERT, which the admin
 * app does not expose.
 *
 * The page enriches each row with city / region / country / user
 * agent from the originating SecurityEvent so the admin can read
 * the ban context without leaving the page.
 */
export default async function BannedDevicesPage() {
  await requireAdminPage("system.read");
  const rows = await listBannedDevicesWithDetail(200).catch(() => []);

  function userAgentSummary(ua: string | null): string {
    if (!ua) return "—";
    return ua.length > 60 ? `${ua.slice(0, 60)}…` : ua;
  }

  return (
    <AdminSection
      title="Banned devices"
      subtitle="Devices banned by signed ban links from Security Breach emails. There is no admin UI to unban — bans are permanent by design."
    >
      <div className="mx-auto max-w-6xl rounded-2xl border border-ink/10 bg-paper p-6">
        {rows.length === 0 ? (
          <p className="text-ink-soft" data-testid="banned-devices-empty">
            No banned devices.
          </p>
        ) : (
          <div
            className="admin__scroll"
            tabIndex={0}
            role="group"
            aria-label="Banned devices table"
          >
            <table className="admin__table" data-testid="banned-devices-table">
              <thead>
                <tr>
                  <th scope="col">Device credential ID</th>
                  <th scope="col">Ban reason</th>
                  <th scope="col">First seen</th>
                  <th scope="col">Last seen</th>
                  <th scope="col">City</th>
                  <th scope="col">Region</th>
                  <th scope="col">Country</th>
                  <th scope="col">User agent</th>
                  <th scope="col">Security event</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} data-testid={`banned-device-row-${row.id}`}>
                    <td>{row.deviceCredentialHash.slice(0, 12)}…</td>
                    <td>{row.banReason}</td>
                    <td>{row.firstSeenAt.toISOString()}</td>
                    <td>{row.lastSeenAt.toISOString()}</td>
                    <td data-testid="banned-device-city">{row.originatingCity ?? "—"}</td>
                    <td data-testid="banned-device-region">{row.originatingRegion ?? "—"}</td>
                    <td data-testid="banned-device-country">{row.originatingCountry ?? "—"}</td>
                    <td
                      data-testid="banned-device-user-agent"
                      title={row.originatingUserAgent ?? undefined}
                    >
                      {userAgentSummary(row.originatingUserAgent)}
                    </td>
                    <td>{row.securityEventId ? row.securityEventId.slice(0, 12) + "…" : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p
          className="mt-6 text-[0.85rem] text-ink-soft"
          data-testid="banned-devices-permanent-notice"
        >
          Bans are permanent. There is no unban button. To re-enable access for a device the only
          path is a manual database operation by a systems-level administrator.
        </p>
      </div>
    </AdminSection>
  );
}
