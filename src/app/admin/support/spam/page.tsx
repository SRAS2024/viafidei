import type { Metadata } from "next";

import { MixedTable } from "@/components/admin/support/shell/MixedTable";
import {
  EMPTY_SPAM,
  LIST_PROBLEM,
  SPAM_ABOUT,
  listOutcome,
  mixedRow,
  spamCaption,
} from "@/components/admin/support/shell/model";
import { ListHead } from "@/components/admin/support/shell/SupportListBody";
import { logUnread, type ListSearchParams } from "@/components/admin/support/shell/SupportListView";
import { requireAdminPage } from "@/lib/admin/guard";
import { SPAM_PAGE } from "@/lib/support/list-names";
import { listSpam } from "@/lib/support/lists";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: `${SPAM_PAGE.label} · Support` };

/** Spam: the tickets moved there, the latest moved first. */
export default async function SupportSpam({
  searchParams,
}: {
  searchParams: Promise<ListSearchParams>;
}) {
  await requireAdminPage("support.read");
  const now = new Date();
  const found = await listSpam().catch((error: unknown) => {
    logUnread("spam", error);
    return null;
  });

  return (
    <div className="admin__page desk-list">
      <ListHead
        title={SPAM_PAGE.label}
        about={SPAM_ABOUT}
        outcome={listOutcome(await searchParams)}
        problem={found === null ? LIST_PROBLEM : null}
      />
      {found === null ? null : found.rows.length === 0 ? (
        <p className="admin__empty">{EMPTY_SPAM}</p>
      ) : (
        <MixedTable
          rows={found.rows.map((row) => mixedRow(row, now))}
          caption={spamCaption(found.rows.length, found.more)}
          spam
        />
      )}
    </div>
  );
}
