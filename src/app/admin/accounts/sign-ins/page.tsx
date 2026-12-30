import type { Metadata } from "next";
import Link from "next/link";

import { Pager } from "@/components/admin/accounts/Pager";
import { ResultsHeading } from "@/components/admin/accounts/ResultsHeading";
import { SignInTable } from "@/components/admin/accounts/SignInTable";
import { ZoneField } from "@/components/admin/accounts/ZoneField";
import { PageMessage } from "@/components/admin/PageMessage";
import { findMember } from "@/lib/accounts/members";
import {
  isSignInDoor,
  isSignInKind,
  listMemberSignIns,
  SIGN_IN_DOOR_LABELS,
  SIGN_IN_DOORS,
  SIGN_IN_KIND_LABELS,
  SIGN_IN_KINDS,
  SIGN_IN_LOG_DAYS,
  type SignInDoor,
  type SignInKind,
} from "@/lib/accounts/sign-ins";
import { dayRange, isDay, knownZone } from "@/lib/admin/day-range";
import { requireAdminPage } from "@/lib/admin/guard";
import { pageParam, pageWindow } from "@/lib/support/pagination";

export const dynamic = "force-dynamic";

const PER_PAGE = 50;

type Query = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<Query> };

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

type Door = SignInDoor | "app";
const DOOR_LABELS: Record<Door, string> = { ...SIGN_IN_DOOR_LABELS, app: "Either app" };

function read(query: Query) {
  const door = one(query.door);
  const kind = one(query.kind);
  const from = one(query.from);
  const to = one(query.to);
  return {
    door: isSignInDoor(door) || door === "app" ? (door as Door) : undefined,
    kind: isSignInKind(kind) ? (kind as SignInKind) : undefined,
    from: from && isDay(from) ? from : undefined,
    to: to && isDay(to) ? to : undefined,
    zone: knownZone(one(query.zone)),
    account: one(query.account)?.slice(0, 64),
    page: pageParam(query.page),
  };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { door, kind, page } = read(await searchParams);
  const parts = [
    kind ? `${SIGN_IN_KIND_LABELS[kind]}s` : "Sign-ins",
    ...(door ? [DOOR_LABELS[door]] : []),
    ...(page > 1 ? [`page ${page}`] : []),
  ];
  return { title: parts.join(", ") };
}

/** Every sign-up and sign-in of a member, and the door it came through, the newest first. */
export default async function AdminSignInsPage({ searchParams }: Props) {
  await requireAdminPage("accounts.read");
  const query = await searchParams;
  const asked = read(query);
  const { door, kind, from, to, zone } = asked;
  const now = new Date();
  const member = asked.account ? await findMember(asked.account) : null;
  const backwards = from !== undefined && to !== undefined && from > to;
  const filter = {
    door,
    kind,
    ...(asked.account ? { userId: member?.id ?? "nobody" } : {}),
    ...dayRange(from, to, zone),
  };
  const first = backwards
    ? { rows: [], total: 0 }
    : await listMemberSignIns(filter, { skip: (asked.page - 1) * PER_PAGE, take: PER_PAGE });
  const window = pageWindow(asked.page, first.total, PER_PAGE);
  // A page past the last one shows the last one.
  const { rows, total } =
    window.page === asked.page
      ? first
      : await listMemberSignIns(filter, { skip: window.offset, take: PER_PAGE });

  const filtered = Boolean(door || kind || from || to);
  const hrefFor = (page: number) => {
    const params = new URLSearchParams();
    if (door) params.set("door", door);
    if (kind) params.set("kind", kind);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (from || to) params.set("zone", zone);
    if (member) params.set("account", member.id);
    if (page > 1) params.set("page", String(page));
    return params.size > 0 ? `/admin/accounts/sign-ins?${params}` : "/admin/accounts/sign-ins";
  };

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Sign-ins</h1>
        <p className="admin__lede">
          Every sign-up and sign-in on the website and in the apps. A sign-in is kept for up to{" "}
          {SIGN_IN_LOG_DAYS} days, and a sign-up for as long as the account.
        </p>
      </div>
      {asked.account ? (
        <p>
          {member ? (
            <>
              Only those of <Link href={`/admin/accounts/${member.id}`}>{member.name}</Link>.{" "}
            </>
          ) : (
            <>That account no longer exists. </>
          )}
          <Link href="/admin/accounts/sign-ins">Show everybody’s</Link>
        </p>
      ) : null}

      <form method="get" className="admin__form admin__form--inline" role="search">
        {member ? <input type="hidden" name="account" value={member.id} /> : null}
        <input type="hidden" name="fresh" value="1" />
        <div className="admin__form-row">
          <div>
            <label htmlFor="sign-ins-door">On</label>
            <select id="sign-ins-door" name="door" className="field" defaultValue={door ?? ""}>
              <option value="">Website or app</option>
              {[...SIGN_IN_DOORS, "app" as const].map((value) => (
                <option key={value} value={value}>
                  {DOOR_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sign-ins-kind">What</label>
            <select id="sign-ins-kind" name="kind" className="field" defaultValue={kind ?? ""}>
              <option value="">Sign-ups and sign-ins</option>
              {SIGN_IN_KINDS.map((value) => (
                <option key={value} value={value}>
                  {SIGN_IN_KIND_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sign-ins-from">First day</label>
            <input
              id="sign-ins-from"
              name="from"
              type="date"
              className="field"
              defaultValue={from}
              aria-describedby={backwards ? "sign-ins-backwards" : "sign-ins-days"}
              aria-invalid={backwards ? true : undefined}
            />
          </div>
          <div>
            <label htmlFor="sign-ins-to">Last day</label>
            <input
              id="sign-ins-to"
              name="to"
              type="date"
              className="field"
              defaultValue={to}
              aria-describedby={backwards ? "sign-ins-backwards" : "sign-ins-days"}
              aria-invalid={backwards ? true : undefined}
            />
          </div>
        </div>
        {backwards ? (
          <div id="sign-ins-backwards">
            <PageMessage tone="problem">The last day is before the first day.</PageMessage>
          </div>
        ) : null}
        <ZoneField hintId="sign-ins-days" />
        <div className="admin__actions">
          <button type="submit" className="btn">
            Show
          </button>
          {filtered ? (
            <Link
              href={
                member
                  ? `/admin/accounts/sign-ins?account=${member.id}`
                  : "/admin/accounts/sign-ins"
              }
              className="btn btn--quiet"
            >
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      {backwards ? null : (
        <section className="admin__section" aria-labelledby="sign-ins-list">
          <ResultsHeading id="sign-ins-list" fresh={query.fresh}>
            {filtered ? "Found" : "All of them"}: {total.toLocaleString("en-US")}
          </ResultsHeading>
          {rows.length === 0 ? (
            <p className="admin__empty">
              {filtered || member ? "Nothing matches." : "Nobody has signed in yet."}
            </p>
          ) : (
            <SignInTable rows={rows} caption="Sign-ups and sign-ins, the newest first" now={now} />
          )}
          <Pager page={window.page} pageCount={window.pageCount} href={hrefFor} />
        </section>
      )}
    </div>
  );
}
