import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminStatusText } from "@/components/admin/AdminStatusText";
import { DetailsFields, RoleFields } from "@/components/admin/AdminUserForms";
import { PageMessage } from "@/components/admin/PageMessage";
import { SessionTable } from "@/components/admin/SessionTable";
import { SignInHistory } from "@/components/admin/SignInHistory";
import { When } from "@/components/admin/When";
import { adminStatus, findAdmin, refusalSentence } from "@/lib/admin/directory";
import { requireAdminPage } from "@/lib/admin/guard";
import { adminUserName } from "@/lib/admin/identity";
import { isAdminRole, ROLE_LABEL } from "@/lib/admin/permissions";
import { listAdminSessions } from "@/lib/auth/admin-session";

export const metadata: Metadata = { title: "Admin details" };
export const dynamic = "force-dynamic";

const DONE: Record<string, string> = {
  added: "Added. The invitation was emailed to them. Its link works once, for 24 hours.",
  details: "Saved.",
  email: "Saved. They are signed out and now sign in with the new address.",
  role: "Saved. They are signed out, and have the new role when they sign in again.",
  invited: "A new invitation was emailed to them. Its link works once, for 24 hours.",
  reset: "A password reset link was emailed to them. It works once, for 24 hours.",
  disabled:
    "Disabled. They are signed out everywhere and cannot sign in. Their open support tickets go to another available admin, or back to the Queue.",
  enabled: "Their sign-in is on again, with the password they had.",
  signed_out: "They are signed out everywhere.",
};
const UNSENT: Record<string, string> = {
  added_unsent:
    "Added, but the invitation email did not go out. Use “Resend invitation” below to try again.",
  unsent: "The email did not go out. Try again in a few minutes.",
};

export default async function AdminUserPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ problem?: string; done?: string }>;
}) {
  await requireAdminPage("admins.manage");
  const { id } = await params;
  const { problem, done = "" } = await searchParams;
  const user = await findAdmin(id);
  if (!user || user.deletedAt) notFound();

  const now = new Date();
  const name = adminUserName(user);
  const sessions = (await listAdminSessions(user.id, { now })).filter((session) => session.live);
  const action = `/api/admin/admins/${user.id}`;
  const refusal = refusalSentence(problem) ?? (Object.hasOwn(UNSENT, done) ? UNSENT[done] : null);
  const said = Object.hasOwn(DONE, done) ? DONE[done] : null;

  return (
    <div className="admin__page">
      <p className="admin__crumb">
        <Link href="/admin/admins">Admin Users</Link>
      </p>
      <div className="admin__page-head">
        <h1 className="admin__title">{name}</h1>
      </div>
      {refusal ? (
        <PageMessage tone="problem">{refusal}</PageMessage>
      ) : said ? (
        <PageMessage>{said}</PageMessage>
      ) : null}

      <dl className="admin__facts">
        <div>
          <dt>Role</dt>
          <dd>{isAdminRole(user.role) ? ROLE_LABEL[user.role] : user.role}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <AdminStatusText status={adminStatus(user, now)} now={now} />
          </dd>
        </div>
        <div>
          <dt>Added</dt>
          <dd>
            <When at={user.createdAt} now={now} />
          </dd>
        </div>
        <div>
          <dt>Last sign-in</dt>
          <dd>{user.lastSignInAt ? <When at={user.lastSignInAt} now={now} /> : "Never"}</dd>
        </div>
      </dl>

      <section className="admin__section" aria-labelledby="admin-details">
        <h2 id="admin-details">Name and email address</h2>
        <form method="post" action={action} className="admin-users__form admin__form">
          <input type="hidden" name="action" value="details" />
          <DetailsFields idPrefix="edit" user={user} />
          <p className="admin__hint">A new address signs them out.</p>
          <div className="admin__actions">
            <button type="submit" className="btn">
              Save details
            </button>
          </div>
        </form>
      </section>

      <section className="admin__section" aria-labelledby="admin-role">
        <h2 id="admin-role">Role</h2>
        <form method="post" action={action} className="admin-users__form admin__form">
          <input type="hidden" name="action" value="role" />
          <RoleFields idPrefix="edit" role={user.role} />
          <p className="admin__hint">A new role signs them out.</p>
          <div className="admin__actions">
            <button type="submit" className="btn">
              Save role
            </button>
          </div>
        </form>
      </section>

      <section className="admin__section" aria-labelledby="admin-sign-in">
        <h2 id="admin-sign-in">Sign-in</h2>
        <SessionTable sessions={sessions} now={now} canEnd={false} />
        <div className="admin__actions">
          {user.disabledAt ? null : (
            <form method="post" action={action}>
              <input type="hidden" name="action" value="link" />
              <button type="submit" className="btn btn--quiet">
                {user.passwordHash ? "Email a password reset link" : "Resend invitation"}
              </button>
            </form>
          )}
          {sessions.length > 0 ? (
            <form method="post" action={action}>
              <input type="hidden" name="action" value="sign_out" />
              <button type="submit" className="btn btn--quiet">
                Sign them out everywhere
              </button>
            </form>
          ) : null}
          <form method="post" action={action}>
            <input type="hidden" name="action" value={user.disabledAt ? "enable" : "disable"} />
            <button
              type="submit"
              className="btn btn--quiet"
              aria-describedby={user.disabledAt ? undefined : "admin-disable-tickets"}
            >
              {user.disabledAt ? "Turn their sign-in back on" : "Disable their sign-in"}
            </button>
          </form>
        </div>
        {user.disabledAt ? null : (
          <p id="admin-disable-tickets" className="admin__hint">
            Disabling hands their open support tickets to another available admin, or back to the
            Queue.
          </p>
        )}
      </section>

      <SignInHistory names={[user.email]} now={now} />

      <section className="admin__section" aria-labelledby="admin-delete">
        <h2 id="admin-delete">Delete</h2>
        <details className="admin__disclosure">
          <summary>Delete {name}</summary>
          <form method="post" action={action} className="admin__confirm">
            <input type="hidden" name="action" value="delete" />
            <p>
              They are signed out everywhere and can never sign in as this admin again. Their open
              support tickets go to another available admin, or back to the Queue. What they worked
              on stays, with their name. This cannot be undone.
            </p>
            <div className="admin__actions">
              <button type="submit" className="btn btn--danger">
                Yes, delete {name}
              </button>
            </div>
          </form>
        </details>
      </section>
    </div>
  );
}
