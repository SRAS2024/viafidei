import { describe, expect, it } from "vitest";
import { reconcileGifts } from "@/lib/give/reconcile";
import type { StripeConfig } from "@/lib/give/stripe";
import { fakeGiveDb, fakeStripe, type StripeCall } from "./fake-db";

// No webhook: the timer asks Stripe and keeps each gift's record true.

const STRIPE: StripeConfig = { secretKey: "sk_test_stubstubstubstub", publishableKey: null };
const NOW = new Date("2026-11-28T12:00:00Z");

function base(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    giftCents: 1000,
    feeCents: 61,
    totalCents: 1061,
    coverFee: true,
    locale: "en",
    ipHash: "i",
    networkHash: "n",
    deviceHash: "d",
    createdAt: new Date(NOW.getTime() - 2 * 3_600_000),
    ...extra,
  };
}

describe("reconciling gifts", () => {
  it("settles open gifts, books fees, refunds made in the Dashboard and disputes", async () => {
    const db = fakeGiveDb();
    await db.donation.create({
      data: base("open1", { status: "processing", stripePaymentIntentId: "pi_open" }),
    });
    await db.donation.create({
      data: base("paid1", {
        status: "succeeded",
        stripePaymentIntentId: "pi_paid",
        stripeChargeId: "ch_paid",
      }),
    });
    await db.donation.create({ data: base("lost1", { status: "unknown" }) });
    const handler = (call: StripeCall) => {
      if (call.path === "/v1/payment_intents/pi_open") {
        return {
          status: 200,
          body: {
            id: "pi_open",
            status: "succeeded",
            metadata: { product: "viafidei", donationId: "open1" },
            latest_charge: { id: "ch_open" },
          },
        };
      }
      if (call.path === "/v1/payment_intents/search") {
        const q = call.params.get("query") ?? "";
        if (q.includes("donationId")) return { status: 200, body: { data: [], has_more: false } };
        return { status: 200, body: { data: [], has_more: false } };
      }
      if (call.path === "/v1/charges") {
        return {
          status: 200,
          body: {
            data: [
              {
                id: "ch_paid",
                status: "succeeded",
                payment_intent: "pi_paid",
                disputed: false,
                balance_transaction: { fee: 61, net: 1000 },
              },
              {
                id: "ch_fail",
                status: "failed",
                payment_intent: "pi_paid",
                payment_method_details: { type: "card", card: { fingerprint: "fp_t" } },
              },
            ],
            has_more: false,
          },
        };
      }
      if (call.path === "/v1/refunds") {
        return {
          status: 200,
          body: {
            data: [
              {
                id: "re_dash",
                payment_intent: "pi_paid",
                amount: 300,
                status: "succeeded",
                reason: null,
              },
            ],
            has_more: false,
          },
        };
      }
      if (call.path === "/v1/disputes") {
        return {
          status: 200,
          body: {
            data: [
              { id: "dp_1", payment_intent: "pi_paid", amount: 1061, status: "needs_response" },
            ],
            has_more: false,
          },
        };
      }
      return undefined;
    };
    const stripe = fakeStripe(handler);
    const report = await reconcileGifts({
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      now: () => NOW,
    });
    const byId = Object.fromEntries(db.donation.rows.map((r) => [r.id, r]));
    expect(byId.open1).toMatchObject({ status: "succeeded", stripeChargeId: "ch_open" });
    expect(byId.paid1).toMatchObject({
      stripeFeeCents: 61,
      netCents: 1000,
      refundedCents: 300,
      disputed: true,
      disputeStatus: "needs_response",
      disputedCents: 1061,
    });
    // Never made at Stripe: closed after half an hour.
    expect(byId.lost1).toMatchObject({ status: "canceled" });
    expect(db.donationRefund.rows[0]).toMatchObject({
      stripeRefundId: "re_dash",
      source: "stripe",
      amountCents: 300,
    });
    expect(report.failures).toBe(1);
    expect(db.giftRiskEvent.rows.some((r) => r.subject === "card" && r.kind === "failure")).toBe(
      true,
    );
    expect(stripe.calls.every((c) => c.method === "GET")).toBe(true);
  });

  it("cancels a 3-D Secure step left for half an hour, so its secret can try no other card", async () => {
    const db = fakeGiveDb();
    await db.donation.create({
      data: base("wait1", { status: "requires_action", stripePaymentIntentId: "pi_wait" }),
    });
    const stripe = fakeStripe((call) => {
      if (call.path === "/v1/payment_intents/pi_wait") {
        return {
          status: 200,
          body: {
            id: "pi_wait",
            status: "requires_action",
            metadata: { product: "viafidei", donationId: "wait1" },
          },
        };
      }
      if (call.path === "/v1/payment_intents/pi_wait/cancel")
        return { status: 200, body: { id: "pi_wait", status: "canceled" } };
      return { status: 200, body: { data: [], has_more: false } };
    });
    const report = await reconcileGifts({
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      now: () => NOW,
    });
    expect(report.cancelled).toBe(1);
    expect(db.donation.rows[0]).toMatchObject({ status: "canceled" });
    const cancel = stripe.calls.find((c) => c.path.endsWith("/cancel"))!;
    expect(cancel.params.get("cancellation_reason")).toBe("abandoned");
  });

  it("does nothing until the Stripe key is set", async () => {
    expect(await reconcileGifts({ db: fakeGiveDb() as never, stripe: null })).toMatchObject({
      skipped: "stripe_not_configured",
    });
  });
});
