import type { Metadata } from "next";
import Link from "next/link";

import { requireAdminPage } from "@/lib/admin/guard";
import { isAdminPermission, refusalFor } from "@/lib/admin/permissions";

export const metadata: Metadata = { title: "Not included in your role" };

/** Where a page sends a signed-in admin whose role does not include it. */
export default async function AdminForbidden({
  searchParams,
}: {
  searchParams: Promise<{ need?: string }>;
}) {
  const admin = await requireAdminPage("me.manage");
  const { need } = await searchParams;
  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Not included in your role</h1>
      </div>
      <p>{refusalFor(admin.role, isAdminPermission(need) ? need : null)}</p>
      <p className="admin__actions">
        <Link href="/admin" className="btn">
          Go to the Dashboard
        </Link>
      </p>
    </div>
  );
}
