import type { Metadata } from "next";
import Link from "next/link";

import { When } from "@/components/admin/When";
import { requireAdminPage } from "@/lib/admin/guard";
import { listAuditLogs } from "@/lib/data/audit-log";

export const metadata: Metadata = { title: "Audit trail" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 200) || undefined;

/** Everything admins and the site's own tools did, newest first. */
export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage("audit.read");
  const query = await searchParams;
  const actor = one(query.actor);
  const action = one(query.action);
  const cursor = one(query.after);
  // A cursor whose row is gone, or was never one, starts again from the newest.
  const { items, nextCursor } = await listAuditLogs({
    actor,
    action,
    cursor,
    take: PAGE_SIZE,
  }).catch(() => listAuditLogs({ actor, action, take: PAGE_SIZE }));
  const now = new Date();
  const older = new URLSearchParams();
  if (actor) older.set("actor", actor);
  if (action) older.set("action", action);
  if (nextCursor) older.set("after", nextCursor);

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Audit trail</h1>
      </div>
      <p className="small">
        Also: <Link href="/admin/logs/accounts">account actions only</Link>,{" "}
        <Link href="/admin/logs/admin">admin actions only</Link>,{" "}
        <Link href="/admin/logs/worker">the Worker log</Link>.
      </p>

      <form method="get" className="admin__form admin__form--inline" role="search">
        <div className="admin__form-row">
          <div>
            <label htmlFor="audit-actor">Who</label>
            <input
              id="audit-actor"
              name="actor"
              className="field"
              defaultValue={actor}
              autoCapitalize="none"
              aria-describedby="audit-help"
            />
          </div>
          <div>
            <label htmlFor="audit-action">What was done</label>
            <input
              id="audit-action"
              name="action"
              className="field"
              defaultValue={action}
              autoCapitalize="none"
              aria-describedby="audit-help"
            />
          </div>
        </div>
        <p className="admin__hint" id="audit-help">
          Who is the exact name or address an admin signs in with. What was done can be part of the
          name, such as “login” or “admin.user”.
        </p>
        <div className="admin__actions">
          <button type="submit" className="btn">
            Show
          </button>
          {actor || action ? (
            <Link href="/admin/audit" className="btn btn--quiet">
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      <section className="admin__section" aria-labelledby="audit-entries">
        <h2 id="audit-entries">{cursor ? "Older entries" : "Newest entries"}</h2>
        {items.length === 0 ? (
          <p>Nothing matches.</p>
        ) : (
          <div className="admin__scroll" tabIndex={0} role="group" aria-label="Audit trail table">
            <table className="admin__table">
              <caption className="admin-sr">Audit entries, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Who</th>
                  <th scope="col">What was done</th>
                  <th scope="col">To what</th>
                  <th scope="col">Connection</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <When at={row.createdAt} now={now} />
                    </td>
                    <td>{row.actorUsername ?? "The site"}</td>
                    <td>
                      <span className="admin__code">{row.action}</span>
                    </td>
                    <td>
                      {row.entityType} <span className="admin__code">{row.entityId}</span>
                    </td>
                    <td>{row.ipAddress ?? "Not recorded"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="admin__actions">
          {cursor ? (
            <Link
              href={`/admin/audit${actor || action ? `?${new URLSearchParams({ ...(actor ? { actor } : {}), ...(action ? { action } : {}) })}` : ""}`}
              className="btn btn--quiet"
            >
              Newest entries
            </Link>
          ) : null}
          {nextCursor ? (
            <Link href={`/admin/audit?${older}`} className="btn btn--quiet">
              Older entries
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  );
}
