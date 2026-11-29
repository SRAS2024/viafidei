import { describe, expect, it } from "vitest";
import {
  coveringFeeCents,
  expectedCardFeeCents,
  formatUsd,
  isGiftAmount,
  parseAmountToCents,
  quoteGift,
  refundSplit,
} from "@/lib/give/fee";

// The card-fee line ("Add $0.68 so Via Fidei receives your full $10.00") at every fee
// Stripe takes for a gift: the standard card price, 2.9% + 30 cents, plus Radar's 7 cents
// per screened transaction (owner: "All fees should be included"), to the cent.

describe("the card fee", () => {
  it("is 2.9% rounded half up, plus 30 cents, plus Radar's 7 cents", () => {
    expect(expectedCardFeeCents(1000)).toBe(66); // 29.0 + 30 + 7
    expect(expectedCardFeeCents(1068)).toBe(68); // 30.972 -> 31, + 30 + 7
    expect(expectedCardFeeCents(100)).toBe(40); // 2.9 -> 3, + 30 + 7
    expect(expectedCardFeeCents(50)).toBe(38); // 1.45 -> 1, + 30 + 7
    expect(expectedCardFeeCents(1724)).toBe(87); // 49.996 -> 50, + 30 + 7
  });

  it.each([
    [100, 41],
    [500, 53],
    [1000, 68],
    [2000, 98],
    [2500, 113],
    [5000, 187],
    [10000, 337],
    [25000, 785],
    [100000, 3025],
    [1000000, 29904],
    [1234, 75],
  ])("a gift of %i cents takes %i cents to cover", (gift, fee) => {
    expect(coveringFeeCents(gift)).toBe(fee);
  });

  it("always leaves the whole gift, and never asks a cent more than needed", () => {
    for (let gift = 100; gift <= 20_000; gift += 1) {
      const fee = coveringFeeCents(gift);
      const total = gift + fee;
      expect(total - expectedCardFeeCents(total)).toBeGreaterThanOrEqual(gift);
      expect(total - 1 - expectedCardFeeCents(total - 1)).toBeLessThan(gift);
    }
    for (let gift = 20_000; gift <= 1_000_000; gift += 997) {
      const total = gift + coveringFeeCents(gift);
      expect(total - expectedCardFeeCents(total)).toBeGreaterThanOrEqual(gift);
      expect(total - 1 - expectedCardFeeCents(total - 1)).toBeLessThan(gift);
    }
  });

  it("quotes the gift with the line on and off", () => {
    expect(quoteGift(1000, true)).toEqual({
      giftCents: 1000,
      feeCents: 68,
      totalCents: 1068,
      coverFee: true,
    });
    expect(quoteGift(1000, false)).toEqual({
      giftCents: 1000,
      feeCents: 0,
      totalCents: 1000,
      coverFee: false,
    });
    expect(quoteGift(100, true).totalCents).toBe(141);
  });

  it("keeps gifts between US$1 and US$10,000", () => {
    expect(isGiftAmount(99)).toBe(false);
    expect(isGiftAmount(100)).toBe(true);
    expect(isGiftAmount(1_000_000)).toBe(true);
    expect(isGiftAmount(1_000_001)).toBe(false);
    expect(isGiftAmount(150.5)).toBe(false);
    expect(isGiftAmount("1000")).toBe(false);
    expect(() => quoteGift(50, true)).toThrow(RangeError);
    expect(() => quoteGift(1_000_001, false)).toThrow(RangeError);
  });
});

describe("a typed amount", () => {
  it.each([
    ["25", 2500],
    ["25.5", 2550],
    ["25.05", 2505],
    ["$25.00", 2500],
    [" 25 ", 2500],
    ["1,000", 100000],
    ["1,000.50", 100050],
    ["10,000", 1000000],
    ["12,50", 1250],
    ["1.000,50", 100050],
    ["US$ 40", 4000],
    ["40 USD", 4000],
  ])("reads %s as %i cents", (text, cents) => {
    expect(parseAmountToCents(text)).toBe(cents);
  });

  it.each(["", "abc", "1.234.5", "12.345", "5.000", "-5", "5e3", "25.555", "$", "1,00,000"])(
    "refuses %s",
    (text) => {
      expect(parseAmountToCents(text)).toBeNull();
    },
  );
});

describe("refunds", () => {
  const donation = { giftCents: 1000, feeCents: 68, totalCents: 1068 };

  it("comes off the fee and the gift in proportion, adding up exactly", () => {
    expect(refundSplit(donation, 0, 1068)).toEqual({ giftCents: 1000, feeCents: 68 });
    const first = refundSplit(donation, 0, 500);
    const second = refundSplit(donation, 500, 568);
    expect(first.giftCents + second.giftCents).toBe(1000);
    expect(first.feeCents + second.feeCents).toBe(68);
  });
});

describe("money in the reader's language", () => {
  it("writes US dollars", () => {
    expect(formatUsd(1068, "en")).toBe("$10.68");
    expect(formatUsd(1000000, "en")).toBe("$10,000.00");
    expect(formatUsd(1068, "fr")).toMatch(/10,68/);
  });
});
