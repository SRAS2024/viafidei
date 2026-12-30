import type { Metadata } from "next";

import {
  MemberList,
  memberListTitle,
  type MemberListQuery,
} from "@/components/admin/accounts/MemberList";
import { requireAdminPage } from "@/lib/admin/guard";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<MemberListQuery> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return { title: memberListTitle("/admin/accounts", await searchParams) };
}

/** Every account made on the website or in the apps, the newest first. */
export default async function AdminAccountsPage({ searchParams }: Props) {
  await requireAdminPage("accounts.read");
  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">All accounts</h1>
      </div>
      <MemberList path="/admin/accounts" query={await searchParams} />
    </div>
  );
}
