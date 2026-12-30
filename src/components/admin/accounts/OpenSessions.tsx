import { When } from "@/components/admin/When";
import { memberPath } from "@/lib/accounts/form-answers";
import type { OpenSession } from "@/lib/accounts/members";
import type { Refusal } from "@/lib/accounts/outcomes";
import { aboutNote, NoteField } from "./NoteField";
import { Refused } from "./Refused";

/**
 * Where a member is signed in now, and the way to end one of those sessions or all of them.
 * The reason comes before the list, because one reason serves whichever button is pressed.
 * Each button says by ear whose session it ends: the console has a "Sign out" of its own.
 */
export function OpenSessions({
  userId,
  name,
  sessions,
  refusal,
  canEnd,
  now,
}: {
  userId: string;
  name: string;
  sessions: OpenSession[];
  refusal: Refusal | null;
  canEnd: boolean;
  now: Date;
}) {
  if (sessions.length === 0) {
    return (
      <>
        <Refused id="sessions-refused" refusal={refusal} />
        <p className="admin__empty">Not signed in anywhere, on the website or in the apps.</p>
      </>
    );
  }
  const table = (
    <div className="admin__scroll" tabIndex={0} role="group" aria-label="Open sessions table">
      <table className="admin__table">
        <caption className="admin-sr">Open sessions, the last used first</caption>
        <thead>
          <tr>
            <th scope="col">Device</th>
            <th scope="col">On</th>
            <th scope="col">Signed in</th>
            <th scope="col">Last used</th>
            {canEnd ? <th scope="col">End</th> : null}
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => (
            <tr key={`${session.ref.place}:${session.ref.id}`}>
              <th scope="row" className="admin__row-header">
                {session.device}
              </th>
              <td>{session.door}</td>
              <td className="admin__when">
                <When at={session.signedInAt} now={now} />
              </td>
              <td className="admin__when">
                <When at={session.lastUsedAt} now={now} />
              </td>
              {canEnd ? (
                <td>
                  <button
                    type="submit"
                    name="session"
                    value={`${session.ref.place}:${session.ref.id}`}
                    className="btn btn--quiet admin__slot-action"
                  >
                    End this session
                    <span className="admin-sr">
                      {" "}
                      on {session.device}, {session.door}
                    </span>
                  </button>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  if (!canEnd) return table;
  return (
    <form method="post" action={`/api${memberPath(userId)}/sessions`}>
      <Refused id="sessions-refused" refusal={refusal} />
      <div className="admin__form">
        <NoteField
          id="sessions-note"
          label="To end a session, first write why."
          rows={2}
          refusedBy={aboutNote(refusal) ? "sessions-refused" : undefined}
        />
        <p className="admin__hint">They can sign in again with their password.</p>
      </div>
      <div className="admin-accounts__under">{table}</div>
      <div className="admin__actions">
        <button type="submit" name="session" value="all" className="btn">
          Sign out everywhere<span className="admin-sr"> for {name}</span>
        </button>
      </div>
    </form>
  );
}
