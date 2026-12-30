import type { AdminSessionListing } from "@/lib/auth/admin-session";
import { When } from "./When";

/** The browsers one admin is signed in on. `mine` is the stored id of the reader's own. */
export function SessionTable({
  sessions,
  mine,
  now,
  canEnd,
}: {
  sessions: AdminSessionListing[];
  mine?: string;
  now: Date;
  canEnd: boolean;
}) {
  if (sessions.length === 0) return <p>Not signed in on any browser.</p>;
  return (
    <div className="admin__scroll" tabIndex={0} role="group" aria-label="Sessions table">
      <table className="admin__table">
        <caption className="admin-sr">Browsers signed in, newest first</caption>
        <thead>
          <tr>
            <th scope="col">Browser</th>
            <th scope="col">Signed in</th>
            <th scope="col">Last used</th>
            {canEnd ? <th scope="col">Sign out</th> : null}
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => {
            const device = session.deviceLabel ?? "Unknown browser";
            return (
              <tr key={session.id}>
                <th scope="row" className="admin__row-header">
                  {device}
                  {session.id === mine ? " (this browser)" : ""}
                </th>
                <td>
                  <When at={session.authenticatedAt} now={now} />
                </td>
                <td>
                  <When at={session.lastActivityAt} now={now} />
                </td>
                {canEnd ? (
                  <td>
                    {session.id === mine ? (
                      "Use Sign out above"
                    ) : (
                      <form method="post" action="/api/admin/me/sessions">
                        <input type="hidden" name="session" value={session.id} />
                        <button type="submit" className="btn btn--quiet admin__slot-action">
                          Sign out<span className="admin-sr"> {device}</span>
                        </button>
                      </form>
                    )}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
