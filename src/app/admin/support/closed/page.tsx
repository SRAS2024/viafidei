import type { Metadata } from "next";

import { listTitle } from "@/components/admin/support/shell/model";
import {
  SupportListView,
  type ListSearchParams,
} from "@/components/admin/support/shell/SupportListView";
import { requireAdminPage } from "@/lib/admin/guard";
import { pageParam } from "@/lib/support/pagination";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<ListSearchParams> };

/** "Closed · Support", or "Closed, page 2 · Support", so moving to another page is announced. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return { title: listTitle("closed", pageParam((await searchParams).page)) };
}

/** Closed: the closed tickets, most recently closed first, twenty a page. */
export default async function SupportClosed({ searchParams }: Props) {
  const admin = await requireAdminPage("support.read");
  return <SupportListView list="closed" admin={admin} params={await searchParams} />;
}
