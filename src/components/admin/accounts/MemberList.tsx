import Link from "next/link";

import { PageMessage } from "@/components/admin/PageMessage";
import {
  countMembersByShow,
  isMemberShow,
  listMembers,
  MEMBER_SHOW_LABELS,
  MEMBER_SHOWS,
  type MemberShow,
} from "@/lib/accounts/members";
import { doneSentence, problemSentence } from "@/lib/accounts/outcomes";
import { openSearch } from "@/lib/admin/search-token";
import { pageParam } from "@/lib/support/pagination";
import { MemberTable } from "./MemberTable";
import { Pager } from "./Pager";

/**
 * All accounts and Search: the same box, the same filters, the same table. All accounts shows
 * everybody until something is typed; Search shows nobody until something is.
 */

type One = string | string[] | undefined;
export type MemberListQuery = {
  show?: One;
  page?: One;
  /** What was searched for, sealed (src/lib/admin/search-token.ts). */
  find?: One;
  /** Straight from the search box: say what was found. Links to the filters leave it out. */
  fresh?: One;
  done?: One;
  problem?: One;
};

type ListPage = "/admin/accounts" | "/admin/accounts/search";

export function readMemberQuery(query: MemberListQuery): {
  show: MemberShow;
  page: number;
  words: string | null;
  token: string | null;
  /** A search is in the address that this server can no longer read. */
  lost: boolean;
} {
  const words = openSearch(query.find);
  return {
    show: isMemberShow(query.show) ? query.show : "all",
    page: pageParam(query.page),
    words,
    token: words === null ? null : (query.find as string),
    lost: query.find !== undefined && words === null,
  };
}

/** What a page of the list is called, in the tab and to VoiceOver as a link moves to it. */
export function memberListTitle(path: ListPage, query: MemberListQuery): string {
  const { show, page, words } = readMemberQuery(query);
  const what =
    words !== null
      ? show === "all"
        ? "Search results"
        : `Search results, ${MEMBER_SHOW_LABELS[show]}`
      : path === "/admin/accounts"
        ? MEMBER_SHOW_LABELS[show]
        : "Search";
  return page > 1 ? `${what}, page ${page}` : what;
}

function heading(show: MemberShow, words: string | null): string {
  if (words === null) return MEMBER_SHOW_LABELS[show];
  const found = `ound for “${words}”`;
  return show === "all" ? `F${found}` : `${MEMBER_SHOW_LABELS[show]}, f${found}`;
}

function foundSentence(show: MemberShow, words: string, count: number): string {
  const found =
    count === 0
      ? `no account matches “${words}”.`
      : `${count.toLocaleString("en-US")} ${count === 1 ? "account" : "accounts"} found for “${words}”.`;
  return show === "all" ? found.replace(/^n/, "N") : `${MEMBER_SHOW_LABELS[show]}: ${found}`;
}

export async function MemberList({ path, query }: { path: ListPage; query: MemberListQuery }) {
  const { show, page, words, token, lost } = readMemberQuery(query);
  const onList = path === "/admin/accounts";
  const hrefFor = (to: { show?: MemberShow; page?: number }) => {
    const params = new URLSearchParams();
    const next = to.show ?? show;
    if (next !== "all") params.set("show", next);
    if (token) params.set("find", token);
    if (to.page && to.page > 1) params.set("page", String(to.page));
    return params.size > 0 ? `${path}?${params}` : path;
  };

  const looked = onList || words !== null;
  const [counts, list] = looked
    ? await Promise.all([countMembersByShow(words), listMembers({ show, words, page })])
    : [null, null];
  const problem = lost ? problemSentence("search_over") : problemSentence(query.problem);
  const done = doneSentence(query.done);
  const now = new Date();

  return (
    <>
      {problem ? (
        <PageMessage tone="problem">{problem}</PageMessage>
      ) : done ? (
        <PageMessage>{done}</PageMessage>
      ) : words !== null && counts && query.fresh === "1" ? (
        <PageMessage>{foundSentence(show, words, counts[show])}</PageMessage>
      ) : null}

      <form method="post" action="/api/admin/accounts/search" role="search" className="admin__form">
        {onList ? <input type="hidden" name="from" value="list" /> : null}
        {onList && show !== "all" ? <input type="hidden" name="show" value={show} /> : null}
        <label htmlFor="accounts-search">Name, email address or account ID</label>
        <input
          id="accounts-search"
          name="q"
          type="search"
          className="field"
          defaultValue={words ?? ""}
          maxLength={120}
          required={!onList}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <div className="admin__actions">
          <button type="submit" className="btn">
            Search
          </button>
          {words !== null ? (
            <Link href={path} className="btn btn--quiet">
              Clear the search
            </Link>
          ) : null}
        </div>
      </form>

      {counts && list ? (
        <section className="admin__section" aria-labelledby="accounts-list">
          <nav aria-label="Which accounts">
            <ul className="admin__tabs">
              {MEMBER_SHOWS.map((one) => (
                <li key={one}>
                  <Link
                    className="admin__tab"
                    href={hrefFor({ show: one })}
                    aria-current={one === show ? "page" : undefined}
                  >
                    {MEMBER_SHOW_LABELS[one]}{" "}
                    <span className="admin__tab-count">{counts[one].toLocaleString("en-US")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <h2 id="accounts-list">
            {heading(show, words)}: {counts[show].toLocaleString("en-US")}
          </h2>
          {list.rows.length === 0 ? (
            <p className="admin__empty">{words !== null ? "Nobody matches." : EMPTY[show]}</p>
          ) : (
            <MemberTable
              rows={list.rows}
              caption={`${heading(show, words)}, the newest first`}
              now={now}
            />
          )}
          <Pager
            page={list.window.page}
            pageCount={list.window.pageCount}
            href={(to) => hrefFor({ page: to })}
          />
        </section>
      ) : null}
    </>
  );
}

const EMPTY: Record<MemberShow, string> = {
  all: "Nobody has made an account yet.",
  website: "No account has been used on the website alone.",
  app: "No account has been used in the apps alone.",
  both: "No account has been used both on the website and in the apps.",
  held: "Nothing is held.",
};
