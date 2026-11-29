import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";
import { optOutInTime } from "@/lib/legal/opt-out";

import { AdminSection } from "../_sections/AdminSection";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 100;

/**
 * Every published version of the Via Fidei Agreement (with its SHA-256) and
 * the acceptance records, newest first, or one member's by email address, and the
 * arbitration opt-outs with a form to record one from its ticket. Records have
 * no edit or delete control: they are evidence, kept 5 years after an account is
 * deleted and then purged by the retention sweep. A record shows a keyed fingerprint of
 * the network address, never the address.
 */
export default async function AgreementRecordsPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[]; optout?: string | string[] }>;
}) {
  const admin = await requireAdmin();
  if (!admin) redirect("/admin/login");
  const { email: rawEmail, optout: rawOptOut } = await searchParams;
  const optOutResult = typeof rawOptOut === "string" ? rawOptOut : "";
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";

  const member = email
    ? await prisma.user
        .findUnique({ where: { email }, select: { id: true, firstName: true, lastName: true } })
        .catch(() => null)
    : null;
  const where = email ? { userId: member?.id ?? "-" } : {};
  const [versions, rows, total] = await Promise.all([
    prisma.agreementVersion
      .findMany({
        orderBy: [{ version: "desc" }, { locale: "asc" }],
        select: { version: true, locale: true, sha256: true, effectiveAt: true, createdAt: true },
      })
      .catch(() => []),
    prisma.agreementAcceptance
      .findMany({ where, orderBy: { acceptedAt: "desc" }, take: PAGE_SIZE })
      .catch(() => []),
    prisma.agreementAcceptance.count({ where }).catch(() => 0),
  ]);
  const optOuts = await prisma.legalOptOut
    .findMany({ orderBy: { receivedAt: "desc" }, take: PAGE_SIZE })
    .catch(() => []);
  const users = await prisma.user
    .findMany({
      where: {
        id: {
          in: [
            ...new Set([
              ...rows.map((r) => r.userId),
              ...optOuts.flatMap((o) => (o.userId ? [o.userId] : [])),
            ]),
          ],
        },
      },
      select: { id: true, email: true },
    })
    .catch(() => []);
  const emailOf = new Map(users.map((u) => [u.id, u.email]));
  const current = englishAgreement();
  const justRecorded = optOuts.find((o) => o.id === optOutResult) ?? null;
  const optOutMessage =
    optOutResult === "invalid"
      ? "Not recorded: enter the email address it came from and the day it was received."
      : optOutResult === "failed"
        ? "Not recorded: the database did not answer. Try again."
        : justRecorded
          ? `Opt-out recorded${justRecorded.ticketRef ? ` for ${justRecorded.ticketRef}` : ""}. ${
              justRecorded.userId
                ? optOutInTime(justRecorded.firstAcceptedAt, justRecorded.receivedAt) === false
                  ? "It came more than 30 days after the first acceptance, so it is late; tell the member by reply."
                  : justRecorded.firstAcceptedAt
                    ? "It came within 30 days of the first acceptance."
                    : "The account has not accepted the Agreement yet, so it is in time."
                : "No account has that address; it is kept by the address's fingerprint."
            } Confirm it to the member by email.`
          : "";

  return (
    <AdminSection
      titleKey="admin.agreement.title"
      subtitle="Versions of the Via Fidei Agreement, each member's acceptance and the arbitration opt-outs. Evidence: nothing here can be edited or deleted."
    >
      <div className="mx-auto max-w-6xl space-y-10 rounded-2xl border border-ink/10 bg-paper p-6 font-serif">
        <section aria-labelledby="agreement-versions">
          <h2 id="agreement-versions" className="font-display text-2xl text-ink">
            Versions
          </h2>
          <p className="mt-2 text-ink-soft">
            Current version {AGREEMENT_VERSION}, English SHA-256{" "}
            <code className="break-all">{current.sha256}</code>.{" "}
            <a href={`/agreement/${AGREEMENT_VERSION}`} className="vf-link">
              Read it
            </a>
          </p>
          {versions.length === 0 ? (
            <p className="mt-2 text-ink-soft">
              No version is stored yet; the first acceptance stores it.
            </p>
          ) : (
            <table className="mt-4 w-full border-collapse text-sm">
              <caption className="sr-only">Stored versions</caption>
              <thead>
                <tr className="border-b border-ink/10 text-left text-ink-faint">
                  <th scope="col" className="py-2 pr-3">
                    Version
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Language
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Effective
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    SHA-256
                  </th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => (
                  <tr key={`${v.version}-${v.locale}`} className="border-b border-ink/5">
                    <th scope="row" className="py-2 pr-3 text-left font-normal">
                      <a href={`/agreement/${v.version}`} className="vf-link">
                        {v.version}
                      </a>
                    </th>
                    <td className="py-2 pr-3">{v.locale}</td>
                    <td className="py-2 pr-3">{v.effectiveAt.toISOString().slice(0, 10)}</td>
                    <td className="break-all py-2 pr-3">
                      <code>{v.sha256}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section aria-labelledby="agreement-acceptances">
          <h2 id="agreement-acceptances" className="font-display text-2xl text-ink">
            Acceptances
          </h2>
          <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="agreement-email" className="vf-label">
                Member email address
              </label>
              <input
                id="agreement-email"
                name="email"
                type="email"
                defaultValue={email}
                className="vf-input"
                autoComplete="off"
              />
            </div>
            <button type="submit" className="vf-btn vf-btn-primary">
              Show
            </button>
            {email ? (
              <a href="/admin/agreement" className="vf-link-action">
                Show all
              </a>
            ) : null}
          </form>
          <p className="mt-4 text-ink-soft" role="status">
            {email && !member
              ? `No account has the address ${email}. Records of a deleted account are kept by its id only.`
              : `${total} ${total === 1 ? "record" : "records"}${email ? ` for ${email}` : ""}${
                  total > PAGE_SIZE ? `, newest ${PAGE_SIZE} shown` : ""
                }.`}
          </p>
          {rows.length ? (
            <table className="mt-4 w-full border-collapse text-sm" data-testid="agreement-records">
              <caption className="sr-only">Acceptance records, newest first</caption>
              <thead>
                <tr className="border-b border-ink/10 text-left text-ink-faint">
                  <th scope="col" className="py-2 pr-3">
                    Accepted
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Member
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Version
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    How
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Platform
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Text shown
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Consents
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Network fingerprint
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const consents = (r.consents ?? {}) as Record<string, unknown>;
                  return (
                    <tr key={r.id} className="border-b border-ink/5 align-top">
                      <th scope="row" className="py-2 pr-3 text-left font-normal">
                        {r.acceptedAt.toISOString().replace("T", " ").slice(0, 19)} UTC
                      </th>
                      <td className="break-all py-2 pr-3">
                        {emailOf.get(r.userId) ??
                          (r.accountDeletedAt
                            ? `Deleted account ${r.userId} (deleted ${r.accountDeletedAt.toISOString().slice(0, 10)})`
                            : r.userId)}
                      </td>
                      <td className="py-2 pr-3">
                        {r.version}
                        <br />
                        <code className="break-all text-xs">{r.sha256.slice(0, 16)}…</code>
                      </td>
                      <td className="py-2 pr-3">{r.method}</td>
                      <td className="py-2 pr-3">
                        {r.platform}
                        {r.appVersion ? ` ${r.appVersion}` : ""}
                      </td>
                      <td className="py-2 pr-3">
                        {r.shownLocale} (screen {r.locale})
                      </td>
                      <td className="py-2 pr-3">
                        {[
                          consents.agreement === true ? "Agreement" : null,
                          consents.faith === true ? "Faith items" : null,
                        ]
                          .filter(Boolean)
                          .join(", ") || "None"}
                      </td>
                      <td className="py-2 pr-3">
                        <code className="break-all text-xs">
                          {r.ipHmac ? `${r.ipHmac.slice(0, 12)}…` : "None"}
                        </code>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : null}
        </section>
        <section aria-labelledby="opt-outs">
          <h2 id="opt-outs" className="font-display text-2xl text-ink">
            Arbitration opt-outs
          </h2>
          <p className="mt-2 text-ink-soft">
            Record each opt-out email (section 21(l)) from its support ticket. The ticket is deleted
            after 3 years; this record is kept while the account exists and 5 years after it is
            deleted. Only a keyed fingerprint of the address is stored.
          </p>
          {optOutMessage ? (
            <p
              className={`mt-4 ${optOutResult === "invalid" || optOutResult === "failed" ? "vf-notice vf-notice-error" : "vf-notice"}`}
              role={optOutResult === "invalid" || optOutResult === "failed" ? "alert" : "status"}
              data-testid="opt-out-result"
            >
              {optOutMessage}
            </p>
          ) : null}
          <form
            method="post"
            action="/api/admin/agreement/opt-outs"
            className="mt-4 flex flex-wrap items-end gap-3"
          >
            <div>
              <label htmlFor="opt-out-email" className="vf-label">
                Email address it came from
              </label>
              <input
                id="opt-out-email"
                name="email"
                type="email"
                required
                className="vf-input"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="opt-out-received" className="vf-label">
                Day it was received
              </label>
              <input
                id="opt-out-received"
                name="receivedOn"
                type="date"
                required
                className="vf-input"
              />
            </div>
            <div>
              <label htmlFor="opt-out-ticket" className="vf-label">
                Ticket number (optional)
              </label>
              <input
                id="opt-out-ticket"
                name="ticketRef"
                type="text"
                maxLength={80}
                className="vf-input"
                autoComplete="off"
              />
            </div>
            <button type="submit" className="vf-btn vf-btn-primary">
              Record opt-out
            </button>
          </form>
          {optOuts.length ? (
            <table className="mt-4 w-full border-collapse text-sm" data-testid="opt-out-records">
              <caption className="sr-only">Arbitration opt-outs, newest first</caption>
              <thead>
                <tr className="border-b border-ink/10 text-left text-ink-faint">
                  <th scope="col" className="py-2 pr-3">
                    Received
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Member
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Version
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    In time
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Ticket
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Recorded by
                  </th>
                </tr>
              </thead>
              <tbody>
                {optOuts.map((o) => {
                  const inTime = optOutInTime(o.firstAcceptedAt, o.receivedAt);
                  return (
                    <tr key={o.id} className="border-b border-ink/5 align-top">
                      <th scope="row" className="py-2 pr-3 text-left font-normal">
                        {o.receivedAt.toISOString().slice(0, 10)}
                      </th>
                      <td className="break-all py-2 pr-3">
                        {o.userId
                          ? (emailOf.get(o.userId) ??
                            (o.accountDeletedAt
                              ? `Deleted account ${o.userId} (deleted ${o.accountDeletedAt.toISOString().slice(0, 10)})`
                              : o.userId))
                          : "No account (kept by address fingerprint)"}
                      </td>
                      <td className="py-2 pr-3">{o.version}</td>
                      <td className="py-2 pr-3">
                        {inTime === null
                          ? o.userId
                            ? "Yes (no acceptance yet)"
                            : "Unknown (no account)"
                          : inTime
                            ? "Yes"
                            : "No, more than 30 days after the first acceptance"}
                      </td>
                      <td className="py-2 pr-3">{o.ticketRef ?? "None"}</td>
                      <td className="py-2 pr-3">{o.recordedBy}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="mt-4 text-ink-soft">No opt-out is recorded.</p>
          )}
        </section>
      </div>
    </AdminSection>
  );
}
