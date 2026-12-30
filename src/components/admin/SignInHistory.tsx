import { prisma } from "@/lib/db/client";
import { When } from "./When";

const WHAT_HAPPENED: Record<string, string> = {
  "admin.login.success": "Signed in",
  "admin.login.password_verified": "Password accepted, code asked for",
  "admin.login.failed": "Refused: wrong password or address",
};

/** The last 20 tries to sign in under any of one admin's names, from the audit trail. */
export async function SignInHistory({ names, now }: { names: (string | null)[]; now: Date }) {
  const events = await prisma.adminAuditLog.findMany({
    where: {
      action: { in: Object.keys(WHAT_HAPPENED) },
      // A refused try is written down as it was typed.
      OR: names.flatMap((name) =>
        name ? [{ actorUsername: { equals: name, mode: "insensitive" as const } }] : [],
      ),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 20,
  });
  return (
    <section className="admin__section" aria-labelledby="sign-in-history">
      <h2 id="sign-in-history">Sign-in history</h2>
      {events.length === 0 ? (
        <p>Nothing recorded yet.</p>
      ) : (
        <div className="admin__scroll" tabIndex={0} role="group" aria-label="Sign-in history table">
          <table className="admin__table">
            <caption className="admin-sr">The last 20 tries, newest first</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">What happened</th>
                <th scope="col">IP address</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td>
                    <When at={event.createdAt} now={now} />
                  </td>
                  <td>{WHAT_HAPPENED[event.action]}</td>
                  <td>{event.ipAddress ?? "Not kept"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
