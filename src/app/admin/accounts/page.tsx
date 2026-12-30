import type { Metadata } from "next";

import { requireAdminPage } from "@/lib/admin/guard";
import { can } from "@/lib/admin/permissions";
import { UserAccountsClient } from "../users/UserAccountsClient";

export const metadata: Metadata = { title: "All accounts" };
export const dynamic = "force-dynamic";

/** Every account made on the website or in the apps. /admin/users is its older address. */
export default async function AdminAccountsPage() {
  const admin = await requireAdminPage("accounts.read");
  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">All accounts</h1>
      </div>
      <UserAccountsClient canDelete={can(admin.role, "accounts.delete")} />
    </div>
  );
}
