import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionTable } from "@/components/admin/accounts/ActionTable";
import { Agreements, languageName } from "@/components/admin/accounts/Agreements";
import { DeleteForm } from "@/components/admin/accounts/DeleteForm";
import { Gifts } from "@/components/admin/accounts/Gifts";
import { HeldPill } from "@/components/admin/accounts/HeldPill";
import { HoldForm } from "@/components/admin/accounts/HoldForm";
import { LiftForm } from "@/components/admin/accounts/LiftForm";
import { aboutNote, NoteField } from "@/components/admin/accounts/NoteField";
import { OpenSessions } from "@/components/admin/accounts/OpenSessions";
import { Refused } from "@/components/admin/accounts/Refused";
import { SignInTable } from "@/components/admin/accounts/SignInTable";
import { SupportHistory } from "@/components/admin/accounts/SupportHistory";
import { PageMessage } from "@/components/admin/PageMessage";
import { Day, When } from "@/components/admin/When";
import { memberPath } from "@/lib/accounts/form-answers";
import { latestHolds, listMemberActions } from "@/lib/accounts/member-actions";
import { findMember, openSessionsOf } from "@/lib/accounts/members";
import { doneSentence, problemSentence, refusalAt } from "@/lib/accounts/outcomes";
import { listMemberSignIns } from "@/lib/accounts/sign-ins";
import { requireAdminPage } from "@/lib/admin/guard";
import { can, refusalFor } from "@/lib/admin/permissions";

export const dynamic = "force-dynamic";

const SIGN_INS_SHOWN = 50;
const ACTIONS_SHOWN = 50;

/** The tab says which kind of page this is, never whose: names stay out of the history. */
export const metadata: Metadata = { title: "Account" };

/**
 * One member's account: what it is, every sign-up and sign-in with its door, where it is
 * signed in now, and what admins may do to it. Nothing the member saved, wrote or prayed is
 * read or shown.
 */
export default async function AdminAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdminPage("accounts.read");
  const { userId } = await params;
  const query = await searchParams;
  const member = await findMember(userId);
  if (!member) notFound();

  const now = new Date();
  const may = (permission: Parameters<typeof can>[1]) => can(admin.role, permission);
  const mayHold = may("accounts.suspend");
  const [sessions, signIns, actions, holds] = await Promise.all([
    openSessionsOf(member.id, now),
    listMemberSignIns({ userId: member.id }, { take: SIGN_INS_SHOWN }),
    may("moderation.read")
      ? listMemberActions({ userId: member.id }, { take: ACTIONS_SHOWN })
      : null,
    member.heldAt ? latestHolds([member.id]) : null,
  ]);
  const hold = holds?.get(member.id) ?? null;
  const said = doneSentence(query.done);
  const refusal = (form: Parameters<typeof refusalAt>[0]) => refusalAt(form, query);
  const anywhere = query.at === undefined ? problemSentence(query.problem) : null;

  return (
    <div className="admin__page">
      <p className="admin__crumb">
        <Link href="/admin/accounts" className="admin-accounts__link">
          All accounts
        </Link>
      </p>
      <div className="admin__page-head">
        <h1 className="admin__title">
          {member.name} {member.heldAt ? <HeldPill /> : null}
        </h1>
      </div>
      {anywhere ? (
        <PageMessage tone="problem">{anywhere}</PageMessage>
      ) : said ? (
        <PageMessage>{said}</PageMessage>
      ) : null}

      <dl className="admin__facts">
        <div className="admin-accounts__wide">
          <dt>Email</dt>
          <dd>
            {member.email}
            <br />
            <span className="small">{member.emailVerified ? "Confirmed" : "Not confirmed"}</span>
          </dd>
        </div>
        <div>
          <dt>Joined</dt>
          <dd>
            <Day at={member.joinedAt} now={now} />
          </dd>
        </div>
        <div>
          <dt>Signed up on</dt>
          <dd>{member.signedUpOn}</dd>
        </div>
        <div>
          <dt>Uses</dt>
          <dd>{member.uses}</dd>
        </div>
        <div>
          <dt>Last sign-in</dt>
          <dd>
            {member.lastSignInAt ? (
              <>
                <When at={member.lastSignInAt} now={now} />
                <br />
                <span className="small">{member.lastSignInOn}</span>
              </>
            ) : (
              "Not known"
            )}
          </dd>
        </div>
        <div>
          <dt>Language</dt>
          <dd>{languageName(member.language)}</dd>
        </div>
        <div className="admin-accounts__wide">
          <dt>Account ID</dt>
          <dd>
            <span className="admin__code">{member.id}</span>
          </dd>
        </div>
      </dl>

      {member.heldAt ? (
        <section className="admin__section" aria-labelledby="account-held">
          <h2 id="account-held">On hold</h2>
          <div className="admin-accounts__stack">
            <p>
              Held since <When at={member.heldAt} now={now} />
              {hold ? ` by ${hold.adminName}. ${hold.reason ?? "No reason recorded"}.` : "."}
            </p>
            {hold?.note ? <p className="admin__note">{hold.note}</p> : null}
            {may("moderation.lift") ? (
              <LiftForm userId={member.id} name={member.name} refusal={refusal("lift")} />
            ) : (
              <p className="small">{refusalFor(admin.role, "moderation.lift")}</p>
            )}
          </div>
        </section>
      ) : null}

      <section className="admin__section" aria-labelledby="account-sessions">
        <h2 id="account-sessions">Open sessions: {sessions.length}</h2>
        <OpenSessions
          userId={member.id}
          name={member.name}
          sessions={sessions}
          refusal={refusal("sessions")}
          canEnd={mayHold}
          now={now}
        />
      </section>

      <section className="admin__section" aria-labelledby="account-sign-ins">
        <h2 id="account-sign-ins">
          Sign-ups and sign-ins: {signIns.total.toLocaleString("en-US")}
        </h2>
        {signIns.rows.length === 0 ? (
          <p className="admin__empty">None on record.</p>
        ) : (
          <SignInTable
            rows={signIns.rows}
            caption="Sign-ups and sign-ins, the newest first"
            now={now}
            who={false}
          />
        )}
        {signIns.total > SIGN_INS_SHOWN ? (
          <p>
            Only the latest {SIGN_INS_SHOWN} are here.{" "}
            <Link href={`/admin/accounts/sign-ins?account=${member.id}`}>Show all of them</Link>
          </p>
        ) : null}
      </section>

      {may("legal.read") ? (
        <section className="admin__section" aria-labelledby="account-agreements">
          <h2 id="account-agreements">Agreements accepted</h2>
          <Agreements userId={member.id} now={now} />
        </section>
      ) : null}

      {may("support.read") ? (
        <section className="admin__section" aria-labelledby="account-tickets">
          <h2 id="account-tickets">Support tickets</h2>
          <SupportHistory userId={member.id} name={member.name} now={now} />
        </section>
      ) : null}

      {may("finance.read") ? (
        <section className="admin__section" aria-labelledby="account-donations">
          <h2 id="account-donations">Donations</h2>
          <Gifts email={member.email} now={now} />
        </section>
      ) : null}

      {actions ? (
        <section className="admin__section" aria-labelledby="account-history">
          <h2 id="account-history">Notes, and what admins did</h2>
          {actions.rows.length === 0 ? (
            <p className="admin__empty">Nothing has been done to this account.</p>
          ) : (
            <ActionTable
              rows={actions.rows}
              caption="Notes and actions, the newest first"
              now={now}
              whom={false}
            />
          )}
          {actions.total > ACTIONS_SHOWN ? (
            <p className="small">Only the latest {ACTIONS_SHOWN} are here.</p>
          ) : null}
          {mayHold ? (
            <form
              method="post"
              action={`/api${memberPath(member.id)}/notes`}
              className="admin__form admin-accounts__under"
              aria-label="Add a note"
            >
              <Refused id="note-refused" refusal={refusal("note")} />
              <NoteField
                id="account-note"
                label="A note about this account. Only admins read it, and it cannot be changed."
                refusedBy={aboutNote(refusal("note")) ? "note-refused" : undefined}
              />
              <div className="admin__actions">
                <button type="submit" className="btn btn--quiet">
                  Add the note
                </button>
              </div>
            </form>
          ) : null}
        </section>
      ) : null}

      <section className="admin__section" aria-labelledby="account-reset">
        <h2 id="account-reset">Password reset link</h2>
        <Refused id="reset-refused" refusal={refusal("reset")} />
        {!may("accounts.reset_link.send") ? (
          <p className="small">{refusalFor(admin.role, "accounts.reset_link.send")}</p>
        ) : member.heldAt ? (
          <p>Not offered while the account is on hold: a new password would open nothing.</p>
        ) : (
          <form
            method="post"
            action={`/api${memberPath(member.id)}/reset-link`}
            className="admin__form"
          >
            <p className="small">
              Emails {member.email} a link to choose a new password. It works once, for 15 minutes.
            </p>
            <div className="admin__actions">
              <button type="submit" className="btn btn--quiet">
                Send a password reset link
              </button>
            </div>
          </form>
        )}
      </section>

      {member.heldAt ? null : (
        <section className="admin__section" aria-labelledby="account-hold">
          <h2 id="account-hold">Put on hold</h2>
          {mayHold ? (
            <HoldForm userId={member.id} name={member.name} refusal={refusal("hold")} />
          ) : (
            <p className="small">{refusalFor(admin.role, "accounts.suspend")}</p>
          )}
        </section>
      )}

      <section className="admin__section" aria-labelledby="account-delete">
        <h2 id="account-delete">Delete account</h2>
        {may("accounts.delete") ? (
          <DeleteForm
            userId={member.id}
            name={member.name}
            held={member.heldAt !== null}
            refusal={refusal("delete")}
          />
        ) : (
          <p className="small">{refusalFor(admin.role, "accounts.delete")}</p>
        )}
      </section>
    </div>
  );
}
