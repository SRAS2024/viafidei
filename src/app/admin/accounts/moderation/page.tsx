import type { Metadata } from "next";
import Link from "next/link";

import { ActionTable } from "@/components/admin/accounts/ActionTable";
import { Pager } from "@/components/admin/accounts/Pager";
import { ResultsHeading } from "@/components/admin/accounts/ResultsHeading";
import {
  isMemberActionKind,
  listMemberActions,
  MEMBER_ACTION_LABELS,
  recordedKinds,
  type MemberActionKind,
} from "@/lib/accounts/member-actions";
import { requireAdminPage } from "@/lib/admin/guard";
import { pageParam, pageWindow } from "@/lib/support/pagination";

export const dynamic = "force-dynamic";

const PER_PAGE = 50;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = await searchParams;
  const page = pageParam(query.page);
  const parts = [
    "Moderation log",
    ...(isMemberActionKind(query.kind) ? [MEMBER_ACTION_LABELS[query.kind]] : []),
    ...(page > 1 ? [`page ${page}`] : []),
  ];
  return { title: parts.join(", ") };
}

/**
 * Everything admins did to members' accounts, the newest first. This page only reads: if a
 * line is wrong, the remedy is another line, a note that says so.
 */
export default async function AdminModerationLogPage({ searchParams }: Props) {
  await requireAdminPage("moderation.read");
  const query = await searchParams;
  const kinds = await recordedKinds();
  // A kind nobody has recorded reads as the whole log, never as a screen that says there is none.
  const kind: MemberActionKind | undefined =
    isMemberActionKind(query.kind) && kinds.includes(query.kind) ? query.kind : undefined;
  const asked = pageParam(query.page);
  const filter = kind ? { kind } : {};
  const first = await listMemberActions(filter, { skip: (asked - 1) * PER_PAGE, take: PER_PAGE });
  const window = pageWindow(asked, first.total, PER_PAGE);
  const { rows, total } =
    window.page === asked
      ? first
      : await listMemberActions(filter, { skip: window.offset, take: PER_PAGE });
  const now = new Date();
  const hrefFor = (page: number, of: MemberActionKind | undefined = kind) => {
    const params = new URLSearchParams();
    if (of) params.set("kind", of);
    if (page > 1) params.set("page", String(page));
    return params.size > 0 ? `/admin/accounts/moderation?${params}` : "/admin/accounts/moderation";
  };

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Moderation log</h1>
        <p className="admin__lede">Read only. Nothing here can be edited or removed.</p>
      </div>

      {kinds.length > 0 ? (
        <nav aria-label="Action kind">
          <ul className="admin__tabs">
            <li>
              <Link
                className="admin__tab"
                href="/admin/accounts/moderation"
                aria-current={kind === undefined ? "page" : undefined}
              >
                Everything
              </Link>
            </li>
            {kinds.map((one) => (
              <li key={one}>
                <Link
                  className="admin__tab"
                  href={hrefFor(1, one)}
                  aria-current={one === kind ? "page" : undefined}
                >
                  {MEMBER_ACTION_LABELS[one]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <section className="admin__section" aria-labelledby="moderation-list">
        <ResultsHeading id="moderation-list" fresh={query.fresh}>
          {kind ? MEMBER_ACTION_LABELS[kind] : "Everything"}: {total.toLocaleString("en-US")}
        </ResultsHeading>
        {rows.length === 0 ? (
          <p className="admin__empty">Nothing recorded.</p>
        ) : (
          <ActionTable rows={rows} caption="What admins did, the newest first" now={now} />
        )}
        <Pager page={window.page} pageCount={window.pageCount} href={(page) => hrefFor(page)} />
      </section>
    </div>
  );
}
