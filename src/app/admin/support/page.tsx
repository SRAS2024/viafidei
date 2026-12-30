import type { Metadata } from "next";

import { listTitle } from "@/components/admin/support/shell/model";
import {
  SupportListView,
  type ListSearchParams,
} from "@/components/admin/support/shell/SupportListView";
import { requireAdminPage } from "@/lib/admin/guard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: listTitle("queue") };

/** The Queue: every Active ticket, whoever has it, oldest waiting first, on one page. */
export default async function SupportQueue({
  searchParams,
}: {
  searchParams: Promise<ListSearchParams>;
}) {
  const admin = await requireAdminPage("support.read");
  return <SupportListView list="queue" admin={admin} params={await searchParams} />;
}
