import Link from "next/link";

import { usd } from "@/lib/finance/money";
import { Eastern } from "./Eastern";

/** A donation named by its amount and its moment, which tell it apart by ear as an id does not. */
export function GiftLink({
  gift,
  now,
}: {
  gift: { id: string; giftCents: number; createdAt: Date };
  now: Date;
}) {
  return (
    <Link href={`/admin/finance/donations/${gift.id}`}>
      {usd(gift.giftCents)}, <Eastern at={gift.createdAt} now={now} />
    </Link>
  );
}
