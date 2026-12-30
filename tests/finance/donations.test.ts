import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ prisma: {} }));

import {
  chargeMatches,
  filterQuery,
  filterRange,
  giftsFrom,
  readFilter,
  search,
  STATUS_FILTERS,
} from "@/lib/finance/donations";
import { type ChargeFacts, chargeFacts } from "@/lib/finance/stripe-live";
import {
  disputeStatus,
  donationStatus,
  lineWords,
  methodWords,
  outcomeOf,
  outcomePath,
  refundFields,
  refundReason,
  refundStatus,
} from "@/lib/finance/words";
import { fakeStripe } from "../give/fake-db";

const facts = (more: Partial<ChargeFacts> = {}): ChargeFacts => ({
  ...chargeFacts({ id: "ch_1", payment_intent: "pi_1" }),
  ...more,
});
const STRIPE = { secretKey: ["rk", "test", "0".repeat(24)].join("_"), publishableKey: null };

describe("the donations filter", () => {
  it("reads an address, and leaves out what it does not know", () => {
    const filter = readFilter({
      status: "refunded",
      from: "2026-12-01",
      to: ["2026-12-31", "2027-01-01"],
      q: "  Emma ",
      page: "2",
    });
    expect(filter).toEqual({ status: "refunded", from: "2026-12-01", to: "2026-12-31", q: "Emma" });
    expect(filterQuery(filter).toString()).toBe(
      "status=refunded&from=2026-12-01&to=2026-12-31&q=Emma",
    );
    expect(filterRange(filter).to?.toISOString()).toBe("2027-01-01T05:00:00.000Z");
    expect(readFilter({ status: "everything", from: "yesterday" })).toEqual({
      status: "",
      from: "",
      to: "",
      q: "",
    });
    expect(filterQuery(readFilter({})).size).toBe(0);
  });

  it("finds a donor by part of a name or address, or a whole receipt number", () => {
    const charge = facts({
      name: "Zoë Dawson",
      email: "Emma.Dawson@example.com",
      receiptNumber: "1234-5678",
    });
    for (const text of ["zoe", "DAWSON", "emma.dawson@", "1234-5678", "12345678", "#1234 5678"]) {
      expect(chargeMatches(charge, text), text).toBe(true);
    }
    for (const text of ["Bryan", "1234", " ", "-", "#"]) {
      expect(chargeMatches(charge, text), text).toBe(false);
    }
  });

  it("asks Stripe for a name, but not for an id somebody pasted", async () => {
    const stripe = fakeStripe(() => ({
      status: 200,
      body: {
        data: [
          { id: "ch_1", payment_intent: "pi_1", billing_details: { name: "Emma Dawson" } },
          { id: "ch_2", payment_intent: "pi_2", billing_details: { name: "Marcus Bryan" } },
        ],
        has_more: false,
      },
    }));
    const deps = { stripe: STRIPE, fetchImpl: stripe.fetchImpl };
    const found = await search(readFilter({ q: "bryan", from: "2026-12-01" }), deps);
    expect(found).toMatchObject({
      where: { OR: [{ stripePaymentIntentId: { in: ["pi_2"] } }] },
      charges: [{ id: "ch_2" }],
      problem: null,
      readOnly: null,
    });
    expect(stripe.calls[0]!.params.get("created[gte]")).toBe(
      String(Date.parse("2026-12-01T05:00:00Z") / 1000),
    );

    expect((await search(readFilter({ q: "pi_9" }), deps)).where).toEqual({
      stripePaymentIntentId: "pi_9",
    });
    expect((await search(readFilter({ q: "re_9" }), deps)).where).toEqual({
      refunds: { some: { stripeRefundId: "re_9" } },
    });
    const id = "0b5c0a52-4c7e-4f0e-9a51-0f1b2c3d4e5f";
    expect((await search(readFilter({ q: id }), deps)).where).toEqual({ id });
    expect((await search(readFilter({}), deps)).where).toEqual({});
    expect(stripe.calls).toHaveLength(1);
  });

  it("still finds an exact address when Stripe does not answer, and says so", async () => {
    const down = fakeStripe(() => ({ status: 503, body: {} }));
    const found = await search(readFilter({ q: "emma@example.com" }), {
      stripe: STRIPE,
      fetchImpl: down.fetchImpl,
    });
    expect(found.problem).toBe("silent");
    expect(found.where).toEqual({
      OR: [giftsFrom("emma@example.com"), { stripePaymentIntentId: { in: [] } }],
    });
    // The digest is of the address as the give page reads it, whatever way it is typed.
    expect(giftsFrom(" Emma@Example.com ")).toEqual(giftsFrom("emma@example.com"));
  });

  it("says how far back it looked when there was more", async () => {
    let id = 0;
    const busy = fakeStripe(() => ({
      status: 200,
      body: {
        data: Array.from({ length: 100 }, () => ({ id: `ch_${(id += 1)}` })),
        has_more: true,
      },
    }));
    const found = await search(readFilter({ q: "Emma" }), {
      stripe: STRIPE,
      fetchImpl: busy.fetchImpl,
    });
    expect(found.readOnly).toBe(500);
    expect(busy.calls).toHaveLength(5);
  });
});

describe("the words", () => {
  it("every status a donation can have is one of the list's choices", () => {
    const covered = JSON.stringify(STATUS_FILTERS.map((choice) => choice.where));
    const labels = [
      ["created", "Started"],
      ["unknown", "Checking with Stripe"],
      ["requires_action", "Waiting for the donor"],
      ["processing", "Processing"],
      ["succeeded", "Received"],
      ["failed", "Failed"],
      ["canceled", "Canceled"],
    ] as const;
    for (const [status, label] of labels) {
      expect(covered, status).toContain(`"${status}"`);
      expect(donationStatus(status).label).toBe(label);
    }
  });

  it("a state Stripe adds one day is written as it came", () => {
    expect(donationStatus("requires_capture").label).toBe("Requires capture");
    expect(disputeStatus("prevented")).toEqual({ label: "Prevented", tone: "firm", note: "" });
    expect(disputeStatus("constructor").label).toBe("Constructor");
    expect(lineWords({ type: "tax_fee", category: "tax" })).toBe("Tax");
    expect(refundReason("expired_uncaptured_charge")).toBe("Expired uncaptured charge");
  });

  it("a refund with no answer yet is not called failed or made", () => {
    expect(refundStatus({ status: "pending", stripeRefundId: null }).label).toBe(
      "Waiting for Stripe",
    );
    expect(refundStatus({ status: "pending", stripeRefundId: "re_1" }).label).toBe("On its way");
  });

  it("a card is named as far as it is known", () => {
    expect(methodWords({ method: "apple_pay", cardBrand: "visa" }, "4242")).toBe(
      "Apple Pay, Visa ending 4242",
    );
    expect(methodWords({ method: "card", cardBrand: null })).toBe("Card");
    expect(methodWords({ method: null, cardBrand: null })).toBe("Not known yet");
  });
});

describe("what a refund form comes back with", () => {
  it("is a sentence from a closed set, and nothing of a stranger's making", () => {
    const path = outcomePath("d1", "amount", { reason: "duplicate", dollars: "5,00", amount: "" });
    expect(path).toBe("/admin/finance/donations/d1?problem=amount&reason=duplicate&dollars=5%2C00");
    expect(outcomeOf({ problem: "amount" })).toMatchObject({ tone: "problem", step: 2 });
    expect(outcomeOf({ done: "refunded" })?.text).toBe(
      "Stripe accepted the refund. It returns the money to the donor’s card.",
    );
    for (const code of ["toString", "<b>Paid</b>", "", undefined, ["refunded"]]) {
      expect(outcomeOf({ done: code })).toBeNull();
    }
  });

  it("never says that nothing was refunded while that is not known", () => {
    const { text } = outcomeOf({ problem: "unknown" })!;
    expect(text).toMatch(/^Stripe has not said yet whether the refund went through\. Do not start/);
    expect(text).not.toMatch(/no money moved|not made|nothing/i);
  });

  it("keeps what was typed when it could have been typed there", () => {
    expect(refundFields({ reason: "fraudulent", amount: "part", dollars: "12.50" })).toEqual({
      reason: "fraudulent",
      part: true,
      dollars: "12.50",
    });
    expect(refundFields({ reason: "because", dollars: "call 555" })).toEqual({
      reason: "",
      part: false,
      dollars: "",
    });
  });
});
