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
  return { title: memberListTitle("/admin/accounts/search", await searchParams) };
}

/** Finds an account by its name, its email address or its ID. */
export default async function AdminAccountSearchPage({ searchParams }: Props) {
  await requireAdminPage("search.use");
  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Search</h1>
      </div>
      <MemberList path="/admin/accounts/search" query={await searchParams} />
    </div>
  );
}
