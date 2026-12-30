import type { Metadata } from "next";

import { listTitle } from "@/components/admin/support/shell/model";
import {
  SupportListView,
  type ListSearchParams,
} from "@/components/admin/support/shell/SupportListView";
import { requireAdminPage } from "@/lib/admin/guard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: listTitle("mine") };

/** Mine: the open tickets assigned to the signed-in admin, oldest waiting first, on one page. */
export default async function SupportMine({
  searchParams,
}: {
  searchParams: Promise<ListSearchParams>;
}) {
  const admin = await requireAdminPage("support.read");
  return <SupportListView list="mine" admin={admin} params={await searchParams} />;
}
