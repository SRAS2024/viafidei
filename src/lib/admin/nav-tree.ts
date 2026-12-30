/**
 * The console's sidebar: one tree of sections, and the rules that decide which of it a role
 * is drawn. Ported from averentium.com/admin, with Via Fidei's own sections.
 *
 * A group with more than one link the role may open is a native <details> dropdown, one
 * left with a single link is drawn as that link, and one left with none is not drawn. What a
 * role is drawn is `pagesFor(role)`, the table every page's guard asks, so the sidebar can
 * never offer a page that would refuse; it is a courtesy, never the check.
 *
 * Inside the Support area (/admin/support and below) this sidebar is not drawn: the Support
 * pages draw their own (Queue, Mine, Escalated, Closed, History, Spam).
 *
 * Imports nothing, so the sidebar (a Client Component), the server and the tests share it.
 */

export type NavGroupId =
  | "dashboard"
  | "accounts"
  | "support"
  | "finances"
  | "content"
  | "legal"
  | "system"
  | "admins";

export type NavLink = { readonly href: string; readonly label: string };

export type NavGroup = {
  readonly id: NavGroupId;
  /** The group's name on its dropdown; a group drawn as one link uses the link's label. */
  readonly label: string;
  readonly links: readonly NavLink[];
};

export const NAV_TREE: readonly NavGroup[] = [
  { id: "dashboard", label: "Dashboard", links: [{ href: "/admin", label: "Dashboard" }] },
  {
    id: "accounts",
    label: "Accounts",
    links: [
      { href: "/admin/accounts", label: "All accounts" },
      { href: "/admin/accounts/sign-ins", label: "Sign-ins" },
      { href: "/admin/accounts/search", label: "Search" },
      { href: "/admin/accounts/held", label: "Held accounts" },
      { href: "/admin/accounts/moderation", label: "Moderation log" },
    ],
  },
  { id: "support", label: "Support", links: [{ href: "/admin/support", label: "Support" }] },
  {
    id: "finances",
    label: "Finances",
    links: [
      { href: "/admin/finance", label: "Overview" },
      { href: "/admin/finance/donations", label: "Donations" },
      { href: "/admin/finance/refunds", label: "Refunds" },
      { href: "/admin/finance/disputes", label: "Card disputes" },
      { href: "/admin/finance/deposits", label: "Deposits" },
      { href: "/admin/finance/reports", label: "Reports" },
      { href: "/admin/finance/audit", label: "Audit log" },
    ],
  },
  {
    id: "content",
    label: "Content",
    links: [
      { href: "/admin/checklist", label: "Checklist" },
      { href: "/admin/checklist/discovered", label: "Discovered items" },
      { href: "/admin/checklist/approved", label: "Approved for build" },
      { href: "/admin/checklist/queue", label: "Build queue" },
      { href: "/admin/checklist/qa", label: "QA results" },
      { href: "/admin/checklist/published", label: "Published" },
      { href: "/admin/checklist/failed", label: "Failed builds" },
      { href: "/admin/checklist/sources", label: "Sources" },
      { href: "/admin/checklist/janitor/edits", label: "Suggested edits" },
      { href: "/admin/checklist/janitor/deletes", label: "Suggested deletes" },
      { href: "/admin/homepage", label: "Homepage" },
      { href: "/admin/search", label: "Search index" },
      { href: "/admin/media", label: "Media" },
      { href: "/admin/favicon", label: "Favicon" },
    ],
  },
  { id: "legal", label: "Legal", links: [{ href: "/admin/agreement", label: "Agreement" }] },
  {
    id: "system",
    label: "System",
    links: [
      { href: "/admin/diagnostics", label: "Operations" },
      { href: "/admin/logs/worker", label: "Worker log" },
      { href: "/admin/banned-devices", label: "Banned devices" },
      { href: "/admin/audit", label: "Audit trail" },
      // Also in the bar at the top of every console page, for every role.
      { href: "/admin/me", label: "My sign-in" },
    ],
  },
  {
    id: "admins",
    label: "Admin Users",
    links: [{ href: "/admin/admins", label: "Admin Users" }],
  },
];

/** The sections a Support Admin has: Dashboard, Accounts and Support. */
export const SUPPORT_ADMIN_GROUPS: readonly NavGroupId[] = ["dashboard", "accounts", "support"];

export function sidebarFor(role: string | null | undefined, pages: readonly string[]): NavGroup[] {
  const open = new Set(pages);
  return NAV_TREE.filter((group) => role !== "SUPPORT" || SUPPORT_ADMIN_GROUPS.includes(group.id))
    .map((group) => ({ ...group, links: group.links.filter((link) => open.has(link.href)) }))
    .filter((group) => group.links.length > 0);
}

/** Every page a drawn sidebar links to, for the Dashboard's tiles. */
export function sidebarPages(groups: readonly NavGroup[]): Set<string> {
  return new Set(groups.flatMap((group) => group.links.map((link) => link.href)));
}

export const SUPPORT_AREA = "/admin/support";

export function inSupportArea(pathname: string | null | undefined): boolean {
  if (typeof pathname !== "string") return false;
  return pathname === SUPPORT_AREA || pathname.startsWith(`${SUPPORT_AREA}/`);
}

/** Pages kept at their old addresses that belong under another link. */
const BELONGS_UNDER: Record<string, string> = {
  "/admin/users": "/admin/accounts",
  "/admin/logs": "/admin/audit",
  "/admin/logs/accounts": "/admin/audit",
  "/admin/logs/admin": "/admin/audit",
};

/** Overviews own only themselves; every other link owns the paths beneath it. */
const EXACT: ReadonlySet<string> = new Set(["/admin", "/admin/finance"]);

export function owns(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  return !EXACT.has(href) && pathname.startsWith(`${href}/`);
}

const ALL_HREFS: readonly string[] = NAV_TREE.flatMap((group) =>
  group.links.map((link) => link.href),
);

/** The one link that is the current page: the closest owner of the path, or null. */
export function currentHref(pathname: string | null | undefined): string | null {
  if (typeof pathname !== "string") return null;
  const kept = BELONGS_UNDER[pathname];
  if (kept !== undefined) return kept;
  let best: string | null = null;
  for (const href of ALL_HREFS) {
    if (owns(pathname, href) && (best === null || href.length > best.length)) best = href;
  }
  return best;
}

/** The numbers the sidebar shows beside a link; one that could not be read is not shown. */
export type NavCounts = { supportQueue?: number | null };

/** `visible` is what is drawn beside the link, `spoken` what VoiceOver reads after its name. */
export type NavCount = { visible: string; spoken: string };

export function countFor(href: string, counts: NavCounts | undefined): NavCount | null {
  const queue = counts?.supportQueue;
  if (href !== SUPPORT_AREA || typeof queue !== "number" || !(queue > 0)) return null;
  return { visible: `${Math.floor(queue)} in queue`, spoken: `, ${Math.floor(queue)} in queue` };
}
