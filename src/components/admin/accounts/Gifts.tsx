import Link from "next/link";

import { When } from "@/components/admin/When";
import { GIFTS_SHOWN, giftsFrom } from "@/lib/accounts/members";
import { formatUsd } from "@/lib/give/fee";

const METHODS: Record<string, string> = {
  card: "Card",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  link: "Link",
};

/**
 * Donations made with an account's email address, each leading to its own page in Finances. A
 * donation is not tied to an account: it keeps a fingerprint of the address given for its
 * receipt, and that is what is compared.
 */
export async function Gifts({ email, now }: { email: string; now: Date }) {
  const found = await giftsFrom(email);
  const gifts = found.slice(0, GIFTS_SHOWN);
  if (gifts.length === 0) {
    return (
      <p className="admin__empty">
        None with this email address. A donation without a receipt cannot be found here.
      </p>
    );
  }
  const usd = (cents: number) => formatUsd(cents, "en-US");
  return (
    <div className="admin-accounts__stack">
      <p className="small">
        Found by the email address given for the receipt. A donation without a receipt is not here.
      </p>
      <div className="admin__scroll" tabIndex={0} role="group" aria-label="Donations table">
        <table className="admin__table">
          <caption className="admin-sr">Donations, the newest first</caption>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Gift</th>
              <th scope="col">Paid in all</th>
              <th scope="col">Refunded</th>
              <th scope="col">Paid with</th>
            </tr>
          </thead>
          <tbody>
            {gifts.map((gift) => (
              <tr key={gift.id}>
                <th scope="row" className="admin__row-header admin__when">
                  <Link
                    href={`/admin/finance/donations/${gift.id}`}
                    className="admin-accounts__link"
                  >
                    <When at={gift.succeededAt ?? gift.createdAt} now={now} />
                  </Link>
                </th>
                <td>{usd(gift.giftCents)}</td>
                <td>{usd(gift.totalCents)}</td>
                <td>{gift.refundedCents > 0 ? usd(gift.refundedCents) : "No"}</td>
                <td>{METHODS[gift.method ?? ""] ?? "Not known"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {found.length > GIFTS_SHOWN ? (
        <p className="small">Only the latest {GIFTS_SHOWN} are here.</p>
      ) : null}
    </div>
  );
}
