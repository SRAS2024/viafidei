import type { Metadata } from "next";
import Link from "next/link";

import { ActionTable } from "@/components/admin/accounts/ActionTable";
import { HeldPill } from "@/components/admin/accounts/HeldPill";
import { LiftForm } from "@/components/admin/accounts/LiftForm";
import { PageMessage } from "@/components/admin/PageMessage";
import { When } from "@/components/admin/When";
import { latestHolds, listMemberActions } from "@/lib/accounts/member-actions";
import { listHeldMembers } from "@/lib/accounts/members";
import {
  doneSentence,
  problemSentence,
  type AccountProblem,
  type Refusal,
} from "@/lib/accounts/outcomes";
import { requireAdminPage } from "@/lib/admin/guard";
import { can, refusalFor } from "@/lib/admin/permissions";

export const metadata: Metadata = { title: "Held accounts" };
export const dynamic = "force-dynamic";

/** How many lifts the page shows. Everything older is in the moderation log. */
const LIFTS_SHOWN = 50;

/**
 * Every account on hold, the one held longest first: the person at the other end of it has
 * been waiting the longest. A lifted hold drops below, into a record.
 */
export default async function AdminHeldAccountsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdminPage("moderation.read");
  const query = await searchParams;
  const now = new Date();
  const [held, lifts] = await Promise.all([
    listHeldMembers(),
    listMemberActions({ kind: "lifted" }, { take: LIFTS_SHOWN }),
  ]);
  const holds = await latestHolds(held.map((member) => member.id));
  const mayLift = can(admin.role, "moderation.lift");

  const problem = problemSentence(query.problem);
  const done = doneSentence(query.done);
  const about = held.some((member) => member.id === query.account) ? query.account : null;
  const refusalOf = (id: string): Refusal | null =>
    problem && about === id ? { code: query.problem as AccountProblem, sentence: problem } : null;

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Held accounts</h1>
        <p className="admin__lede">
          {held.length === 0
            ? "Nothing is held."
            : `${held.length.toLocaleString("en-US")} on hold, the one held longest first.`}
        </p>
      </div>
      {problem && !about ? (
        <PageMessage tone="problem">{problem}</PageMessage>
      ) : done ? (
        <PageMessage>{done}</PageMessage>
      ) : null}

      <section className="admin__section" aria-labelledby="held-now">
        <h2 id="held-now">On hold now</h2>
        {held.length === 0 ? (
          <p className="admin__empty">Nothing is held.</p>
        ) : (
          held.map((member) => {
            const hold = holds.get(member.id);
            return (
              <article
                key={member.id}
                className="admin__panel"
                aria-labelledby={`held-${member.id}`}
              >
                <h3 id={`held-${member.id}`}>
                  <Link href={`/admin/accounts/${member.id}`} className="admin-accounts__link">
                    {member.name}
                  </Link>{" "}
                  <HeldPill />
                </h3>
                <div className="admin-accounts__stack">
                  <dl className="admin__facts">
                    <div>
                      <dt>Held since</dt>
                      <dd>
                        <When at={member.heldAt} now={now} />
                      </dd>
                    </div>
                    <div>
                      <dt>Held by</dt>
                      <dd>{hold?.adminName ?? "Not recorded"}</dd>
                    </div>
                    <div>
                      <dt>Reason</dt>
                      <dd>{hold?.reason ?? "Not recorded"}</dd>
                    </div>
                    <div className="admin-accounts__wide">
                      <dt>Email</dt>
                      <dd>{member.email}</dd>
                    </div>
                    <div>
                      <dt>Uses</dt>
                      <dd>{member.uses}</dd>
                    </div>
                  </dl>
                  {hold?.note ? <p className="admin__note">{hold.note}</p> : null}
                  {mayLift ? (
                    <LiftForm
                      userId={member.id}
                      name={member.name}
                      refusal={refusalOf(member.id)}
                      from="held"
                    />
                  ) : (
                    <p className="small">{refusalFor(admin.role, "moderation.lift")}</p>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>

      <section className="admin__section" aria-labelledby="held-lifted">
        <h2 id="held-lifted">Lifted</h2>
        {lifts.rows.length === 0 ? (
          <p className="admin__empty">Nothing has been lifted.</p>
        ) : (
          <ActionTable rows={lifts.rows} caption="Holds lifted, the newest first" now={now} />
        )}
        {lifts.total > LIFTS_SHOWN ? (
          <p>
            Only the latest {LIFTS_SHOWN} are here.{" "}
            <Link href="/admin/accounts/moderation?kind=lifted">Show all of them</Link>
          </p>
        ) : null}
      </section>
    </div>
  );
}
