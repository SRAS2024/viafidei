/**
 * Who in the admin console may do what: three roles, one table of permissions, and
 * nothing else decides.
 *
 * The Super Admin is the owner, signed in with ADMIN_EMAIL (or ADMIN_USERNAME) and
 * ADMIN_PASSWORD. The people the owner adds under Admin Users are Admins, who can use
 * everything except Admin Users, or Support Admins, who have the Dashboard, Accounts and
 * Support. The matrix follows averentium.com/admin's.
 *
 * Every console page asks `requireAdminPage(permission)` and every /api/admin route
 * `gateAdminApiCall(req, { permission })`. Asked for no permission, both refuse a Support
 * Admin (`allows`), so a page or route that forgets to name one is closed to them, never
 * open. The role is read from the database on every request, so a change applies at once.
 *
 * Imports nothing, so the sidebar (a Client Component), the server and the tests read the
 * same table.
 */

export const ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN", "SUPPORT"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

/** The roles an added admin may hold. The Super Admin is the environment credential alone. */
export type AssignableRole = Exclude<AdminRole, "SUPER_ADMIN">;

export const ROLE_LABEL: Record<AdminRole, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  SUPPORT: "Support Admin",
};

/** What each role is for, for My sign-in and the Admin Users pages. */
export const ROLE_SUMMARY: Record<AdminRole, string> = {
  SUPER_ADMIN:
    "Everything in the console, and the only one who can add, change, disable or delete admins.",
  ADMIN: "Everything in the console except Admin Users.",
  SUPPORT:
    "The Dashboard, Accounts and Support. Can put an account on hold but never delete one, and sees no money.",
};

/** Admin first, as the owner names them; the radio buttons on Add admin and Change role. */
export const ROLE_CHOICES: readonly {
  value: AssignableRole;
  label: string;
  description: string;
}[] = [
  { value: "ADMIN", label: ROLE_LABEL.ADMIN, description: ROLE_SUMMARY.ADMIN },
  { value: "SUPPORT", label: ROLE_LABEL.SUPPORT, description: ROLE_SUMMARY.SUPPORT },
];

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === "string" && (ADMIN_ROLES as readonly string[]).includes(value);
}

export function isAssignableRole(value: unknown): value is AssignableRole {
  return ROLE_CHOICES.some((choice) => choice.value === value);
}

/** "an Admin", "a Support Admin". */
export function roleWithArticle(role: AdminRole): string {
  return `${/^[AEIOU]/.test(ROLE_LABEL[role]) ? "an" : "a"} ${ROLE_LABEL[role]}`;
}

/** Every permission, with the words that finish "Your role does not include …". */
export const PERMISSION_LABEL = {
  "overview.read": "the Dashboard",
  "search.use": "searching the console",
  "me.manage": "managing your own sign-in",
  "accounts.read": "reading accounts",
  "accounts.suspend": "putting accounts on hold",
  "accounts.reset_link.send": "sending password reset links",
  "accounts.edit": "changing accounts",
  "accounts.delete": "deleting accounts",
  "moderation.read": "reading held accounts and the moderation log",
  "moderation.lift": "lifting holds",
  "support.read": "reading support tickets",
  "support.write": "answering and handling support tickets",
  "finance.read": "reading donations and finances",
  "finance.refund": "refunding donations",
  "finance.report": "making financial reports",
  "content.read": "reading the content tools",
  "content.write": "changing the site’s content",
  "legal.read": "reading the agreement records",
  "legal.record": "recording an opt-out received by email",
  "system.read": "the operations and log pages",
  "system.manage": "running the system tools",
  "audit.read": "reading the audit trail",
  "admins.manage": "adding, changing and deleting admins",
} as const;

export type AdminPermission = keyof typeof PERMISSION_LABEL;

/** The permissions a Support Admin holds. An Admin holds all but SUPER_ADMIN_ONLY. */
const SUPPORT_PERMISSIONS: ReadonlySet<AdminPermission> = new Set([
  "overview.read",
  "search.use",
  "me.manage",
  "accounts.read",
  "accounts.suspend",
  "accounts.reset_link.send",
  "moderation.read",
  "moderation.lift",
  "support.read",
  "support.write",
]);

const SUPER_ADMIN_ONLY: ReadonlySet<AdminPermission> = new Set(["admins.manage"]);

export const ADMIN_PERMISSIONS = Object.keys(PERMISSION_LABEL) as AdminPermission[];

export function isAdminPermission(value: unknown): value is AdminPermission {
  return typeof value === "string" && Object.hasOwn(PERMISSION_LABEL, value);
}

/** Whether a role holds a permission. Anything not known is refused. */
export function can(role: string | null | undefined, permission: string): boolean {
  if (!isAdminRole(role) || !isAdminPermission(permission)) return false;
  if (role === "SUPER_ADMIN") return true;
  if (SUPER_ADMIN_ONLY.has(permission)) return false;
  return role === "ADMIN" || SUPPORT_PERMISSIONS.has(permission);
}

/** `can`, and for a caller that names no permission: anybody but a Support Admin. */
export function allows(
  role: string | null | undefined,
  permission: AdminPermission | undefined,
): boolean {
  if (permission !== undefined) return can(role, permission);
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

export function rolesWith(permission: AdminPermission): AdminRole[] {
  return ADMIN_ROLES.filter((role) => can(role, permission));
}

/** The sentence a refusal is explained with. */
export function refusalFor(role: AdminRole, permission: AdminPermission | null): string {
  const who = `The ${ROLE_LABEL[role]} role`;
  if (permission === null) {
    return `${who} does not include that page or action. Ask the Super Admin if you need it.`;
  }
  const ownerOnly = rolesWith(permission).every((holder) => holder === "SUPER_ADMIN");
  return `${who} does not include ${PERMISSION_LABEL[permission]}. ${
    ownerOnly ? "Only the Super Admin can do that." : "Ask the Super Admin if you need it."
  }`;
}

/**
 * Every console page and the permission it asks for. The sidebar draws only the links whose
 * page is open to the role, and a test holds each page file to the permission written here.
 */
export const PAGE_PERMISSIONS: Record<string, AdminPermission> = {
  "/admin": "overview.read",
  "/admin/me": "me.manage",
  "/admin/forbidden": "me.manage",

  "/admin/accounts": "accounts.read",
  "/admin/accounts/sign-ins": "accounts.read",
  "/admin/accounts/search": "search.use",
  "/admin/accounts/held": "moderation.read",
  "/admin/accounts/moderation": "moderation.read",
  "/admin/accounts/[userId]": "accounts.read",
  "/admin/users": "accounts.read",

  "/admin/support": "support.read",
  "/admin/support/mine": "support.read",
  "/admin/support/escalated": "support.read",
  "/admin/support/closed": "support.read",
  "/admin/support/history": "support.read",
  "/admin/support/spam": "support.read",
  "/admin/support/[number]": "support.read",

  "/admin/finance": "finance.read",
  "/admin/finance/donations": "finance.read",
  "/admin/finance/donations/[id]": "finance.read",
  "/admin/finance/refunds": "finance.read",
  "/admin/finance/disputes": "finance.read",
  "/admin/finance/deposits": "finance.read",
  "/admin/finance/deposits/[id]": "finance.read",
  "/admin/finance/reports": "finance.read",
  "/admin/finance/audit": "finance.read",

  "/admin/checklist": "content.read",
  "/admin/checklist/discovered": "content.read",
  "/admin/checklist/approved": "content.read",
  "/admin/checklist/queue": "content.read",
  "/admin/checklist/qa": "content.read",
  "/admin/checklist/published": "content.read",
  "/admin/checklist/failed": "content.read",
  "/admin/checklist/sources": "content.read",
  "/admin/checklist/janitor/edits": "content.read",
  "/admin/checklist/janitor/deletes": "content.read",
  "/admin/checklist/item/[id]": "content.read",
  "/admin/homepage": "content.write",
  "/admin/search": "content.read",
  "/admin/media": "content.read",
  "/admin/favicon": "content.write",

  "/admin/agreement": "legal.read",

  "/admin/diagnostics": "system.read",
  "/admin/logs": "system.read",
  "/admin/logs/accounts": "audit.read",
  "/admin/logs/admin": "audit.read",
  "/admin/logs/worker": "system.read",
  "/admin/banned-devices": "system.read",
  "/admin/audit": "audit.read",

  "/admin/admins": "admins.manage",
  "/admin/admins/[id]": "admins.manage",
};

/** The console pages a role may open. */
export function pagesFor(role: string | null | undefined): string[] {
  return Object.entries(PAGE_PERMISSIONS)
    .filter(([, permission]) => can(role, permission))
    .map(([path]) => path);
}
