import type { ReactNode } from "react";

import { SupportFrame } from "@/components/admin/support/shell/SupportFrame";
import { logUnread } from "@/components/admin/support/shell/SupportListView";
import { can } from "@/lib/admin/permissions";
import { requireAdmin } from "@/lib/auth";
import { supportActor } from "@/lib/support/actor";
import { listCounts } from "@/lib/support/lists";
import { availabilityOf } from "@/lib/support/routing";

import "./support.css";

/**
 * The Support area (/admin/support and everything below it): the lists and each ticket, inside
 * the desk's own frame. The console's sidebar is left out by `AdminShell` itself; this draws
 * what replaces it.
 *
 * Asked for, not required, like the admin layout above it: a layout is not a security boundary,
 * and each page here begins with its own `requireAdminPage`. With no session, or a role that
 * does not read Support, the page is drawn bare and its own check sends the visitor on.
 *
 * The counts and the switch are read once per page load: every link in the Support area is a
 * plain link, so moving between lists loads the page whole and they are never stale.
 */

export const dynamic = "force-dynamic";

export default async function SupportLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin({ permission: "support.read" });
  if (admin === null) return <>{children}</>;

  const actor = supportActor(admin);
  const canSetAvailability = can(admin.role, "support.write");
  const unread = (what: string) => (error: unknown) => {
    logUnread(what, error);
    return null;
  };
  const [counts, available] = await Promise.all([
    listCounts(actor).catch(unread("sidebar counts")),
    canSetAvailability ? availabilityOf(actor.id).catch(unread("availability")) : null,
  ]);

  return (
    <SupportFrame counts={counts} canSetAvailability={canSetAvailability} available={available}>
      {children}
    </SupportFrame>
  );
}
