import { afterEach, describe, expect, it, vi } from "vitest";

import {
  LIVE_PROBLEM,
  LIVE_TIMEOUT_MS,
  nextDeposit,
  readBalance,
  readCharge,
  readCharges,
  readDeposit,
  readDepositLines,
  readDeposits,
  readDisputes,
  stripePage,
} from "@/lib/finance/stripe-live";
import type { StripeConfig } from "@/lib/give/stripe";
import { fakeStripe } from "../give/fake-db";

// What a page asks Stripe while it is drawn, against a stand-in: never Stripe itself.

const config = (mode: "test" | "live"): StripeConfig => ({
  secretKey: ["rk", mode, "0".repeat(24)].join("_"),
  publishableKey: null,
});
const STRIPE = config("test");
const unix = (iso: string) => Math.floor(Date.parse(iso) / 1000);

afterEach(() => vi.useRealTimers());

function answering(handler: Parameters<typeof fakeStripe>[0]) {
  const stripe = fakeStripe(handler);
  return { ...stripe, deps: { stripe: STRIPE, fetchImpl: stripe.fetchImpl } };
}

describe("when Stripe cannot answer", () => {
  it("each way of it has its own sentence", async () => {
    expect(await readBalance({ stripe: null })).toEqual({ ok: false, problem: "none" });
    for (const [status, problem] of [
      [500, "silent"],
      [503, "silent"],
      [429, "silent"],
      [401, "refused"],
      [403, "refused"],
      [404, "missing"],
    ] as const) {
      const { deps } = answering(() => ({ status, body: { error: { type: "api_error" } } }));
      expect(await readCharge("ch_1", deps)).toEqual({ ok: false, problem });
    }
    expect(LIVE_PROBLEM.silent).toBe("Stripe did not answer. Reload the page in a minute.");
  });

  it("a page waits six seconds and no longer, however many answers it needs", async () => {
    vi.useFakeTimers();
    let asked = 0;
    const slow = ((_: string, init: RequestInit) => {
      asked += 1;
      return new Promise((_resolve, reject) => {
        init.signal!.addEventListener("abort", () => reject(new Error("aborted")));
      });
    }) as unknown as typeof fetch;
    const read = readBalance({ stripe: STRIPE, fetchImpl: slow });
    await vi.advanceTimersByTimeAsync(LIVE_TIMEOUT_MS - 1);
    let done = false;
    void read.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await read).toEqual({ ok: false, problem: "silent" });
    expect(asked).toBe(1);

    // Four seconds an answer: the second is not waited for to its end, and the first is kept.
    const steady = (async (input: string, init: RequestInit) => {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, 4_000);
        init.signal!.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(new Error("aborted"));
        });
      });
      const after = new URL(input).searchParams.get("starting_after");
      return new Response(
        JSON.stringify({ data: [{ id: after ? "ch_2" : "ch_1" }], has_more: true }),
      );
    }) as unknown as typeof fetch;
    const many = readCharges({ from: null, to: null }, { stripe: STRIPE, fetchImpl: steady });
    await vi.advanceTimersByTimeAsync(LIVE_TIMEOUT_MS);
    const got = await many;
    expect(got.ok && got.value.charges.map((charge) => charge.id)).toEqual(["ch_1"]);
    expect(got.ok && got.value.more).toBe(true);
  });
});

describe("what Stripe says", () => {
  it("the balance is the dollars in it", async () => {
    const { deps } = answering(() => ({
      status: 200,
      body: {
        available: [
          { currency: "usd", amount: 12345 },
          { currency: "eur", amount: 999 },
        ],
        pending: [{ currency: "usd", amount: -50 }],
      },
    }));
    expect(await readBalance(deps)).toEqual({
      ok: true,
      value: { availableCents: 12345, pendingCents: -50 },
    });
  });

  const payout = {
    id: "po_1",
    amount: 5000,
    status: "in_transit",
    arrival_date: unix("2026-12-05T00:00:00Z"),
    created: unix("2026-12-03T10:00:00Z"),
    automatic: true,
    destination: { bank_name: "FIRST BANK", last4: "6789" },
  };

  it("a deposit names its day, its bank and the account's last four", async () => {
    const { deps } = answering(({ path }) =>
      path === "/v1/payouts/po_1" ? { status: 200, body: payout } : undefined,
    );
    expect(await readDeposit("po_1", deps)).toEqual({
      ok: true,
      value: {
        id: "po_1",
        amountCents: 5000,
        status: "in_transit",
        arrivesOn: new Date("2026-12-05T00:00:00Z"),
        createdAt: new Date("2026-12-03T10:00:00Z"),
        automatic: true,
        bank: "FIRST BANK",
        last4: "6789",
        failure: null,
      },
    });
    expect(await readDeposit("po_2", deps)).toEqual({ ok: false, problem: "missing" });
  });

  it("deposits still show when the key may not read the bank account", async () => {
    const { deps, calls } = answering(({ params }) =>
      params.has("expand[0]")
        ? { status: 403, body: { error: { type: "invalid_request_error" } } }
        : { status: 200, body: { data: [{ ...payout, destination: "ba_1" }], has_more: true } },
    );
    const read = await readDeposits({ after: "po_9" }, deps);
    expect(read).toMatchObject({
      ok: true,
      value: { more: true, deposits: [{ id: "po_1", bank: null, last4: null }] },
    });
    expect(calls.map((call) => call.params.get("starting_after"))).toEqual(["po_9", "po_9"]);
  });

  it("the next deposit is the one due soonest that is not in the bank yet", () => {
    const deposit = (id: string, status: string, day: string | null) => ({
      id,
      amountCents: 1,
      status,
      arrivesOn: day ? new Date(day) : null,
      createdAt: null,
      automatic: true,
      bank: null,
      last4: null,
      failure: null,
    });
    const all = [
      deposit("later", "pending", "2026-12-09"),
      deposit("undated", "pending", null),
      deposit("soon", "in_transit", "2026-12-05"),
      deposit("done", "paid", "2026-12-01"),
      deposit("failed", "failed", "2026-12-02"),
    ];
    expect(nextDeposit(all)?.id).toBe("soon");
    expect(nextDeposit(all.slice(3))).toBeNull();
  });

  it("a deposit is made of its charges, refunds and fees, without itself", async () => {
    const { deps, calls } = answering(() => ({
      status: 200,
      body: {
        data: [
          { id: "txn_0", type: "payout", amount: -5000, net: -5000, fee: 0, source: "po_1" },
          {
            id: "txn_1",
            type: "charge",
            reporting_category: "charge",
            amount: 2613,
            fee: 106,
            net: 2507,
            created: unix("2026-12-01T12:00:00Z"),
            source: "ch_1",
          },
        ],
        has_more: false,
      },
    }));
    const read = await readDepositLines("po_1", deps);
    expect(calls[0]!.params.get("payout")).toBe("po_1");
    expect(read).toEqual({
      ok: true,
      value: {
        more: false,
        lines: [
          {
            id: "txn_1",
            type: "charge",
            category: "charge",
            amountCents: 2613,
            feeCents: 106,
            netCents: 2507,
            createdAt: new Date("2026-12-01T12:00:00Z"),
            sourceId: "ch_1",
          },
        ],
      },
    });
  });

  it("a dispute has a deadline, and lists are read to their end", async () => {
    const { deps, calls } = answering(({ params }) => {
      const second = params.get("starting_after") === "dp_1";
      return {
        status: 200,
        body: {
          data: [
            {
              id: second ? "dp_2" : "dp_1",
              payment_intent: "pi_1",
              amount: 2613,
              reason: "fraudulent",
              status: "needs_response",
              created: unix("2026-12-01T00:00:00Z"),
              evidence_details: {
                due_by: unix("2026-12-10T23:59:59Z"),
                submission_count: second ? 1 : 0,
              },
            },
          ],
          has_more: !second,
        },
      };
    });
    const read = await readDisputes({}, deps);
    expect(read.ok && read.value.more).toBe(false);
    expect(read.ok && read.value.disputes).toMatchObject([
      { id: "dp_1", answerBy: new Date("2026-12-10T23:59:59Z"), answered: false },
      { id: "dp_2", paymentIntentId: "pi_1", answered: true },
    ]);
    expect(calls).toHaveLength(2);
  });

  it("a donor is who the wallet or the receipt says, and only Stripe's own receipt is linked", async () => {
    const charge = {
      id: "ch_1",
      payment_intent: "pi_1",
      created: unix("2026-12-01T12:00:00Z"),
      billing_details: { name: " Emma Dawson ", email: "" },
      receipt_email: "emma@example.com",
      receipt_number: "1234-5678",
      receipt_url: "https://pay.stripe.com/receipts/abc",
      payment_method_details: { card: { brand: "visa", last4: "4242" } },
      outcome: { risk_level: "normal", seller_message: "Payment complete." },
    };
    const { deps } = answering(({ path }) => ({
      status: 200,
      body: path.endsWith("ch_1")
        ? charge
        : { ...charge, receipt_url: "https://example.com/receipts/abc" },
    }));
    const read = await readCharge("ch_1", deps);
    expect(read).toMatchObject({
      ok: true,
      value: {
        name: "Emma Dawson",
        email: "emma@example.com",
        receiptNumber: "1234-5678",
        receiptUrl: "https://pay.stripe.com/receipts/abc",
        brand: "visa",
        last4: "4242",
        riskLevel: "normal",
      },
    });
    const other = await readCharge("ch_2", deps);
    expect(other.ok && other.value.receiptUrl).toBeNull();
  });
});

it("links open the Via Fidei account's own Dashboard, in the key's mode", () => {
  expect(stripePage("payments/pi_1", config("live"))).toBe(
    "https://dashboard.stripe.com/acct_1Ugx0bGwJl4vCVuJ/payments/pi_1",
  );
  expect(stripePage("payouts/po_1", config("test"))).toBe(
    "https://dashboard.stripe.com/acct_1Ugx0bGwJl4vCVuJ/test/payouts/po_1",
  );
});
