import type { Metadata } from "next";

import { PageMessage } from "@/components/admin/PageMessage";
import { PasswordField } from "@/components/admin/PasswordField";
import { SessionTable } from "@/components/admin/SessionTable";
import { SignInHistory } from "@/components/admin/SignInHistory";
import { refusalSentence } from "@/lib/admin/directory";
import { MIN_ADMIN_PASSWORD_LENGTH } from "@/lib/admin/directory-rules";
import { requireAdminPage } from "@/lib/admin/guard";
import { SUPER_ADMIN_ID } from "@/lib/admin/identity";
import { ROLE_LABEL, ROLE_SUMMARY } from "@/lib/admin/permissions";
import { listAdminSessions, storedAdminSessionId } from "@/lib/auth/admin-session";

export const metadata: Metadata = { title: "My sign-in" };
export const dynamic = "force-dynamic";

const DONE: Record<string, string> = {
  password: "Your password is changed. Every other browser is signed out.",
  session: "That browser is signed out.",
  sessions: "Every other browser is signed out.",
  none: "There was no other browser to sign out.",
};
const PROBLEMS: Record<string, string> = {
  mismatch: "The two new passwords are not the same.",
  limit: "That is too many tries. Wait 15 minutes and try again.",
};

/** One's own password, and the browsers one is signed in on. Open to every role. */
export default async function AdminMePage({
  searchParams,
}: {
  searchParams: Promise<{ problem?: string; done?: string }>;
}) {
  const admin = await requireAdminPage("me.manage");
  const { problem = "", done = "" } = await searchParams;
  const now = new Date();
  const sessions = (await listAdminSessions(admin.id, { now })).filter((session) => session.live);
  const mine = admin.adminSessionId ? storedAdminSessionId(admin.adminSessionId) : undefined;
  const refusal = Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : refusalSentence(problem);

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">My sign-in</h1>
      </div>
      {refusal ? (
        <PageMessage tone="problem">{refusal}</PageMessage>
      ) : Object.hasOwn(DONE, done) ? (
        <PageMessage>{DONE[done]}</PageMessage>
      ) : null}

      <dl className="admin__facts">
        <div>
          <dt>Name</dt>
          <dd>{admin.name}</dd>
        </div>
        <div>
          <dt>Email address</dt>
          <dd>{admin.email ?? "Not set"}</dd>
        </div>
        <div>
          <dt>Role</dt>
          <dd>{ROLE_LABEL[admin.role]}</dd>
        </div>
      </dl>
      <p className="small">{ROLE_SUMMARY[admin.role]}</p>

      <section className="admin__section" aria-labelledby="me-password">
        <h2 id="me-password">Password</h2>
        {admin.id === SUPER_ADMIN_ID ? (
          <p>
            Your password is ADMIN_PASSWORD in the site’s settings on Railway. Changing it there
            signs you out everywhere.
          </p>
        ) : (
          <form
            method="post"
            action="/api/admin/me/password"
            className="admin-users__form admin__form"
          >
            <PasswordField
              id="current"
              name="current"
              label="Current password"
              autoComplete="current-password"
            />
            <PasswordField
              id="next"
              name="next"
              label="New password"
              autoComplete="new-password"
              minLength={MIN_ADMIN_PASSWORD_LENGTH}
              describedBy="me-password-help"
            />
            <p className="admin__hint" id="me-password-help">
              At least {MIN_ADMIN_PASSWORD_LENGTH} characters. A long ordinary phrase is best.
            </p>
            <PasswordField
              id="again"
              name="again"
              label="Re-enter new password"
              autoComplete="new-password"
              minLength={MIN_ADMIN_PASSWORD_LENGTH}
            />
            <div className="admin__actions">
              <button type="submit" className="btn">
                Change password
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="admin__section" aria-labelledby="me-sessions">
        <h2 id="me-sessions">Where you are signed in</h2>
        <SessionTable sessions={sessions} mine={mine} now={now} canEnd />
        {sessions.length > 1 ? (
          <form method="post" action="/api/admin/me/sessions" className="admin__actions">
            <button type="submit" className="btn btn--quiet">
              Sign out every other browser
            </button>
          </form>
        ) : null}
      </section>

      <SignInHistory names={[admin.email, admin.username]} now={now} />
    </div>
  );
}
