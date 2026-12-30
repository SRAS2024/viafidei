"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import {
  countFor,
  currentHref,
  inSupportArea,
  type NavCount,
  type NavCounts,
  type NavGroup,
  type NavLink,
} from "@/lib/admin/nav-tree";

/**
 * The console's sidebar and the shell it sits in, ported from averentium.com/admin.
 *
 * The tree and who is drawn what live in src/lib/admin/nav-tree.ts; the layout hands this
 * component the groups the role may open and the counts it read. It is a Client Component
 * because which link is the current page is a fact only the browser has once it navigates
 * without reloading: a layout is not drawn again for each page beneath it.
 *
 * For somebody hearing the page: one <nav> named "Admin sections" holding one list; a group
 * is a <details>, read as collapsed or expanded, and the one holding the current page starts
 * open; the current page's link carries aria-current; a count is read once, as words after
 * the link's name ("Support, 3 in queue").
 */

/**
 * Seen as a short pill, heard as a whole phrase. The pill draws its words from `data-count`
 * with CSS (admin-nav.css, empty alternative text), so the count is never read twice.
 */
function Count({ count }: { count: NavCount }) {
  return (
    <>
      <span
        className="admin-nav__count"
        data-tone="info"
        data-count={count.visible}
        aria-hidden="true"
      />
      <span className="admin-sr">{count.spoken}</span>
    </>
  );
}

function SectionLink({
  link,
  current,
  counts,
  top,
}: {
  link: NavLink;
  current: string | null;
  counts?: NavCounts;
  top?: boolean;
}) {
  const count = countFor(link.href, counts);
  return (
    <Link
      href={link.href}
      className={top ? "admin-nav__link admin-nav__link--top" : "admin-nav__link"}
      aria-current={link.href === current ? "page" : undefined}
    >
      <span className="admin-nav__label">{link.label}</span>
      {count === null ? null : <Count count={count} />}
    </Link>
  );
}

export function AdminNav({ groups, counts }: { groups: readonly NavGroup[]; counts?: NavCounts }) {
  const current = currentHref(usePathname());

  return (
    <nav className="admin-nav" aria-label="Admin sections">
      {/* role="list" on purpose: Safari drops the list role from a <ul> without bullets. */}
      <ul className="admin-nav__list" role="list">
        {groups.map((group) => {
          const [only] = group.links;
          if (group.links.length === 1 && only !== undefined) {
            return (
              <li key={group.id} className="admin-nav__item">
                <SectionLink link={only} current={current} counts={counts} top />
              </li>
            );
          }
          const holdsCurrent = group.links.some((link) => link.href === current);
          return (
            <li key={group.id} className="admin-nav__item admin-nav__item--group">
              <details className="admin-nav__group" open={holdsCurrent}>
                <summary
                  className="admin-nav__summary"
                  data-current={holdsCurrent ? "true" : undefined}
                >
                  <span className="admin-nav__label">{group.label}</span>
                </summary>
                <ul className="admin-nav__sub" role="list" aria-label={group.label}>
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <SectionLink link={link} current={current} counts={counts} />
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The console's two columns, the sidebar and the page. Inside the Support area the sidebar is
 * not drawn and the page has the full width for the Support pages' own sidebar; there the
 * `admin-content` id belongs on that layout's page column, so the skip link passes its
 * sidebar too. Decided from the browser's path, because the layout is drawn once and kept.
 */
export function AdminShell({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  const support = inSupportArea(usePathname());
  return (
    <div className="admin__shell" data-sidebar={support ? "none" : "admin"}>
      {support ? null : nav}
      {/* A div: the root layout already has the page's one <main>. */}
      <div
        className="admin__main"
        id={support ? undefined : "admin-content"}
        tabIndex={support ? undefined : -1}
      >
        {children}
      </div>
    </div>
  );
}

/** In the bar of every console page, for every role: one's own password and sessions. */
export function MySignInLink() {
  const here = usePathname() === "/admin/me";
  return (
    <Link href="/admin/me" className="admin-bar__link" aria-current={here ? "page" : undefined}>
      My sign-in
    </Link>
  );
}
