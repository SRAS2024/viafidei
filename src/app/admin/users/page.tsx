import { redirect } from "next/navigation";

import { requireAdminPage } from "@/lib/admin/guard";

export const dynamic = "force-dynamic";

/** The older address of /admin/accounts, kept working. */
export default async function AdminUsersPage(): Promise<never> {
  await requireAdminPage("accounts.read");
  redirect("/admin/accounts");
}
