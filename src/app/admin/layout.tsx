import { randomUUID } from "node:crypto";
import type { Metadata } from "next";

import { AdminBrand } from "@/components/admin/AdminBrand";
import { AdminNav, AdminShell, MySignInLink } from "@/components/admin/AdminNav";
import { RENDER_ATTRIBUTE } from "@/components/admin/console-refresh";
import { SecurityTamperDetector } from "@/components/SecurityTamperDetector";
import { readNavCounts } from "@/lib/admin/counts";
import { sidebarFor } from "@/lib/admin/nav-tree";
import { pagesFor, ROLE_LABEL } from "@/lib/admin/permissions";
import { requireAdmin } from "@/lib/auth";
import { isCurrentDeviceBanned } from "@/lib/security/banned-guard";

import "../globals.css";
import "./admin.css";
import "./admin-nav.css";
import "./admin-users.css";

/**
 * Each page names itself, so the tab says "Accounts · Admin · Via Fidei" and Next's route
 * announcer reads the new name to VoiceOver when a link moves to another page.
 */
export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · Via Fidei" },
  robots: { index: false, follow: false },
};

/** Nothing here may be cached or rendered ahead of time. */
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Banned-device gate at the admin boundary. A banned device cannot
  // see any admin page — the layout short-circuits before any nested
  // server component runs, and there is no admin UI to lift the ban.
  if (await isCurrentDeviceBanned()) {
    return (
      <div lang="en" data-admin-banned className="admin">
        <div className="admin-signin" data-testid="admin-banned-block">
          <h1>Access denied</h1>
          <p>This device has been banned by a Security Breach response. Bans are permanent.</p>
        </div>
      </div>
    );
  }

  /*
   * Asked for, not required: the sign-in page is inside this layout, so requiring an admin
   * here would send it to itself for ever. Each page guards itself (requireAdminPage); a
   * layout is not a security boundary, because Next does not run it again for every page.
   */
  const admin = await requireAdmin({ permission: "me.manage" });

  if (!admin) {
    return (
      <div lang="en" data-admin-surface className="admin">
        <SecurityTamperDetector />
        <header className="admin__bar admin__bar--signed-out">
          <div className="admin__bar-inner">
            <AdminBrand href="/admin/login" />
          </div>
        </header>
        {children}
      </div>
    );
  }

  const groups = sidebarFor(admin.role, pagesFor(admin.role));
  const counts = await readNavCounts(admin.id, admin.role);

  // A new value on every server render, so a client component that asked for a refresh can
  // tell whether it landed (console-refresh.ts). Compared in the browser, never shown.
  const renderStamp = { [RENDER_ATTRIBUTE]: randomUUID() };

  return (
    <div lang="en" data-admin-surface className="admin" {...renderStamp}>
      <SecurityTamperDetector />
      {/* The root layout's skip link is not drawn here: its <main> holds this bar and the
          sidebar, so it would pass neither. */}
      <a href="#admin-content" className="skip-link">
        Skip to page content
      </a>
      <header className="admin__bar">
        <div className="admin__bar-inner">
          <AdminBrand href="/admin" />
          <div className="admin__who">
            <span className="admin__who-name">
              {admin.role === "SUPER_ADMIN"
                ? ROLE_LABEL.SUPER_ADMIN
                : `${admin.name} · ${ROLE_LABEL[admin.role]}`}
            </span>
            <MySignInLink />
            <form method="post" action="/api/admin/logout">
              <button className="btn btn--quiet admin__signout" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <AdminShell nav={<AdminNav groups={groups} counts={counts} />}>{children}</AdminShell>
    </div>
  );
}
