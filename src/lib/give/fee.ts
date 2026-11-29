import { CARD_FEE, MAX_GIFT_CENTS, MIN_GIFT_CENTS } from "./config";

/**
 * What a gift costs the donor. With the card-fee line on ("Add $0.68 so Via Fidei
 * receives your full $10.00") the charge is the smallest amount whose expected Stripe fees,
 * the standard card price plus Radar's screening, still leave the whole gift: never a cent more than needed.
 * With it off, the charge is the gift and Stripe's fee comes out of it. Pure, and the
 * same code runs on the page and on the server, so the line the donor reads is the
 * amount the server charges. (Ported from Help's tested donations quote, 2026-11-28.)
 */

export type GiftQuote = {
  giftCents: number;
  /** What the donor chose to add for the card fee; 0 with the line off. */
  feeCents: number;
  /** What the donor's card is charged. */
  totalCents: number;
  coverFee: boolean;
};

export function isGiftAmount(cents: unknown): cents is number {
  return (
    typeof cents === "number" &&
    Number.isInteger(cents) &&
    cents >= MIN_GIFT_CENTS &&
    cents <= MAX_GIFT_CENTS
  );
}

/**
 * Stripe's expected fees on a charge: 2.9% rounded half up to the cent, plus 30 cents,
 * plus Radar's 7 cents for screening it.
 */
export function expectedCardFeeCents(totalCents: number): number {
  return (
    Math.floor((totalCents * CARD_FEE.rateThousandths + 500) / 1000) +
    CARD_FEE.fixedCents +
    CARD_FEE.radarCents
  );
}

/** The fee that, added to the gift, leaves the whole gift after Stripe's expected fee. */
export function coveringFeeCents(giftCents: number): number {
  if (!Number.isInteger(giftCents) || giftCents <= 0) {
    throw new RangeError("A gift is a positive whole number of cents.");
  }
  let amount = giftCents + expectedCardFeeCents(giftCents);
  while (amount - expectedCardFeeCents(amount) < giftCents) amount += 1;
  while (amount - 1 - expectedCardFeeCents(amount - 1) >= giftCents) amount -= 1;
  return amount - giftCents;
}

export function quoteGift(giftCents: number, coverFee: boolean): GiftQuote {
  if (!isGiftAmount(giftCents)) {
    throw new RangeError(`A gift is between ${MIN_GIFT_CENTS} and ${MAX_GIFT_CENTS} cents.`);
  }
  const feeCents = coverFee ? coveringFeeCents(giftCents) : 0;
  return { giftCents, feeCents, totalCents: giftCents + feeCents, coverFee };
}

/**
 * How much of a refund comes off the covered fee, the rest off the gift: in proportion
 * to the charge, worked on the running total, so many partial refunds add up to exactly
 * the fee once the whole charge is back.
 */
export function refundSplit(
  donation: { giftCents: number; feeCents: number; totalCents: number },
  refundedBeforeCents: number,
  refundCents: number,
): { giftCents: number; feeCents: number } {
  const after = Math.min(donation.totalCents, refundedBeforeCents + refundCents);
  const before = Math.min(donation.totalCents, refundedBeforeCents);
  const feeTo = (refunded: number) =>
    refunded >= donation.totalCents
      ? donation.feeCents
      : Math.floor((refunded * donation.feeCents) / donation.totalCents);
  const feeCents = feeTo(after) - feeTo(before);
  return { giftCents: after - before - feeCents, feeCents };
}

/**
 * An amount as a person types it, in cents, or null when it is not one: "25", "25.5",
 * "$25.00", "1,000", "1,000.50", "12,50" (a decimal comma), "1.000,50". At most two
 * decimals; nothing else is guessed ("5.000" is refused rather than read as $5,000).
 */
export function parseAmountToCents(input: string): number | null {
  const text = input
    .replace(/[\s$ ]/g, "")
    .replace(/^US/i, "")
    .replace(/USD$/i, "");
  if (text === "") return null;
  let whole: string;
  let fraction = "";
  let match: RegExpExecArray | null;
  if ((match = /^(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(text))) {
    whole = match[1]!.replace(/,/g, "");
    fraction = match[2] ?? "";
  } else if ((match = /^(\d{1,3}(?:\.\d{3})+),(\d{1,2})$/.exec(text))) {
    // Dots as thousands only with a decimal comma after them: "5.000" alone is refused,
    // never read as five thousand.
    whole = match[1]!.replace(/\./g, "");
    fraction = match[2] ?? "";
  } else if ((match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text))) {
    whole = match[1]!;
    fraction = match[2] ?? "";
  } else {
    return null;
  }
  if (whole.length > 9) return null;
  const cents = Number.parseInt(whole, 10) * 100 + Number.parseInt(fraction.padEnd(2, "0"), 10);
  return Number.isSafeInteger(cents) ? cents : null;
}

/** A sum of cents as US dollars in the reader's language ("$10.00", "10,00 $US", …). */
export function formatUsd(cents: number, intlLocale: string): string {
  try {
    return new Intl.NumberFormat(intlLocale, { style: "currency", currency: "USD" }).format(
      cents / 100,
    );
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}
