import type { Prisma } from "@prisma/client";

import { csvRow } from "./csv";
import { everyGift } from "./donations";
import { usdPlain } from "./money";
import { easternStamp, monthLabel } from "./periods";
import { disputeTaken, giftNet, type PeriodTotals } from "./totals";
import { cardBrand, disputeStatus, donationStatus, methodWords } from "./words";

/**
 * The files Finances gives out: dollars as plain numbers, times in Eastern time, the same sums
 * as the pages. Donors are not in them: the site does not know who they are (Stripe does), and
 * a file outlives the page it came from.
 */

const DONATION_COLUMNS = [
  "Date (Eastern)",
  "Status",
  "Given",
  "Card fee covered",
  "Charged",
  "Stripe fee",
  "Refunded",
  "Held or lost in disputes",
  "Net",
  "Method",
  "Card",
  "Flagged as risky",
  "Dispute",
  "Donation id",
  "Stripe payment",
  "Stripe charge",
];

const dollars = (cents: number | null) => (cents === null ? null : usdPlain(cents));

export async function* donationRows(where: Prisma.DonationWhereInput): AsyncGenerator<string> {
  yield csvRow(DONATION_COLUMNS);
  for await (const gifts of everyGift(where)) {
    for (const gift of gifts) {
      const received = gift.status === "succeeded";
      yield csvRow([
        easternStamp(gift.createdAt),
        donationStatus(gift.status).label,
        dollars(gift.giftCents),
        dollars(gift.coverFee ? gift.feeCents : 0),
        dollars(received ? gift.totalCents : 0),
        dollars(received ? gift.stripeFeeCents : 0),
        dollars(gift.refundedCents),
        dollars(disputeTaken(gift)),
        dollars(received ? giftNet(gift) : 0),
        gift.method ? methodWords({ method: gift.method, cardBrand: null }) : null,
        cardBrand(gift.cardBrand),
        gift.riskFlag ? "Yes" : "No",
        gift.disputeStatus ? disputeStatus(gift.disputeStatus).label : null,
        gift.id,
        gift.stripePaymentIntentId,
        gift.stripeChargeId,
      ]);
    }
  }
}

const TOTAL_COLUMNS = [
  "Period (Eastern)",
  "Donations",
  "Given",
  "Card fees covered",
  "Charged",
  "Stripe fees",
  "Donations whose Stripe fee is not known yet",
  "Refunded",
  "Held or lost in disputes",
  "Net",
];

export function* totalsRows(periods: readonly PeriodTotals[]): Generator<string> {
  yield csvRow(TOTAL_COLUMNS);
  for (const { year, month, totals } of periods) {
    yield csvRow([
      month === null ? String(year) : monthLabel(year, month),
      totals.gifts,
      dollars(totals.givenCents),
      dollars(totals.feeCoveredCents),
      dollars(totals.chargedCents),
      dollars(totals.stripeFeeCents),
      totals.feesUnknown,
      dollars(totals.refundedCents),
      dollars(totals.disputedCents),
      dollars(totals.netCents),
    ]);
  }
}
