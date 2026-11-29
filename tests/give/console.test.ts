import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  admitConsoleRequest,
  authorizeConsole,
  consoleSignature,
  verifyConsoleSignature,
} from "@/lib/give/console-auth";
import {
  decodeCursor,
  encodeCursor,
  listDonations,
  parseListQuery,
  parseRefundBody,
  refundDonation,
} from "@/lib/give/console";
import type { StripeConfig } from "@/lib/give/stripe";
import { fakeGiveDb, fakeStripe } from "./fake-db";

// The Averentium Console's signed API: the signature (pinned byte for byte so the
// console's signedHeaders agrees), the replay guard, the list and the refund.

const KEY_BYTES = Buffer.alloc(32, 7);
const SECRET = `whsec_${KEY_BYTES.toString("base64")}`;
const OLD = `whsec_${Buffer.alloc(32, 9).toString("base64")}`;
const ENV = {
  VIAFIDEI_CONSOLE_SECRET: SECRET,
  VIAFIDEI_CONSOLE_SECRET_PREVIOUS: OLD,
} as unknown as NodeJS.ProcessEnv;
const NOW_MS = Date.parse("2026-11-28T12:00:00Z");
const TS = String(Math.floor(NOW_MS / 1000));

function headersFor(signed: string, key: Buffer = KEY_BYTES, id = "msg_1", ts = TS): Headers {
  return new Headers({
    "webhook-id": id,
    "webhook-timestamp": ts,
    "webhook-signature": `v1,${consoleSignature(key, id, ts, signed)}`,
  });
}

describe("the console's signature", () => {
  it("is HMAC-SHA256 over id.timestamp.signed, keyed with the bytes after whsec_", () => {
    const expected = crypto
      .createHmac("sha256", KEY_BYTES)
      .update(`msg_1.${TS}./api/averentium/donations?limit=50`)
      .digest("base64");
    expect(consoleSignature(KEY_BYTES, "msg_1", TS, "/api/averentium/donations?limit=50")).toBe(
      expected,
    );
  });

  it("accepts the current and the previous secret, nothing else", () => {
    const keys = [KEY_BYTES, Buffer.alloc(32, 9)];
    const target = "/api/averentium/donations?from=2026-11-01";
    expect(verifyConsoleSignature(keys, headersFor(target), target, NOW_MS).ok).toBe(true);
    expect(
      verifyConsoleSignature(keys, headersFor(target, Buffer.alloc(32, 9)), target, NOW_MS).ok,
    ).toBe(true);
    expect(
      verifyConsoleSignature(keys, headersFor(target, Buffer.alloc(32, 1)), target, NOW_MS),
    ).toMatchObject({ ok: false, status: 401 });
  });

  it("signs the query too: a changed parameter fails", () => {
    const keys = [KEY_BYTES];
    const signedFor = "/api/averentium/donations?from=2026-11-01";
    expect(
      verifyConsoleSignature(
        keys,
        headersFor(signedFor),
        "/api/averentium/donations?from=2025-01-01",
        NOW_MS,
      ).ok,
    ).toBe(false);
  });

  it("refuses a stale or future timestamp and missing headers; is not there without a secret", () => {
    const keys = [KEY_BYTES];
    const old = String(Number(TS) - 301);
    expect(
      verifyConsoleSignature(keys, headersFor("x", KEY_BYTES, "m", old), "x", NOW_MS),
    ).toMatchObject({ reason: "stale" });
    expect(verifyConsoleSignature(keys, new Headers(), "x", NOW_MS)).toMatchObject({ status: 401 });
    expect(verifyConsoleSignature([], headersFor("x"), "x", NOW_MS)).toMatchObject({ status: 404 });
  });

  it("answers a retry of the same request and refuses its id with other content", async () => {
    const db = fakeGiveDb();
    expect(await admitConsoleRequest("msg_9", "body-a", db as never)).toBe(true);
    expect(await admitConsoleRequest("msg_9", "body-a", db as never)).toBe(true);
    expect(await admitConsoleRequest("msg_9", "body-b", db as never)).toBe(false);
    const verdict = await authorizeConsole(headersFor("body-c", KEY_BYTES, "msg_9"), "body-c", {
      env: ENV,
      now: NOW_MS,
      db: db as never,
    });
    expect(verdict).toMatchObject({ ok: false, status: 409 });
  });
});

describe("the list", () => {
  it("reads its query strictly", () => {
    expect(
      parseListQuery(new URLSearchParams("from=2026-11-01&to=2026-12-01&limit=25")),
    ).toMatchObject({ limit: 25 });
    expect(parseListQuery(new URLSearchParams("limit=500"))).toEqual({ invalid: "limit" });
    expect(parseListQuery(new URLSearchParams("from=yesterday"))).toEqual({ invalid: "from" });
    expect(parseListQuery(new URLSearchParams("cursor=***"))).toEqual({ invalid: "cursor" });
    expect(parseListQuery(new URLSearchParams("status=stolen"))).toEqual({ invalid: "status" });
  });

  it("pages newest first with a cursor, and totals the whole range", async () => {
    const db = fakeGiveDb();
    for (let i = 0; i < 5; i += 1) {
      await db.donation.create({
        data: {
          id: `d${i}`,
          status: i === 4 ? "failed" : "succeeded",
          giftCents: 1000,
          feeCents: 68,
          totalCents: 1068,
          coverFee: true,
          locale: "en",
          ipHash: "i",
          networkHash: "n",
          deviceHash: "d",
          stripeFeeCents: 61,
          netCents: 1007,
          createdAt: new Date(Date.UTC(2026, 10, 20 + i)),
        },
      });
    }
    const first = await listDonations(
      { from: new Date("2026-11-01"), to: null, cursor: null, limit: 2, status: null },
      db as never,
    );
    expect(first.donations.map((d) => d.id)).toEqual(["d4", "d3"]);
    expect(first.totals).toMatchObject({
      attempts: 5,
      succeeded: 4,
      giftCents: 4000,
      feeCents: 272,
      totalCents: 4272,
      netCents: 4028,
    });
    const second = await listDonations(
      { from: null, to: null, cursor: decodeCursor(first.nextCursor!), limit: 2, status: null },
      db as never,
    );
    expect(second.donations.map((d) => d.id)).toEqual(["d2", "d1"]);
    const row = second.donations[0]!;
    expect(Object.keys(row)).not.toContain("ipHash");
    expect(Object.keys(row)).not.toContain("emailHash");
    expect(
      decodeCursor(encodeCursor({ createdAt: new Date("2026-11-20T00:00:00Z"), id: "d0" })),
    ).toEqual({ createdAt: new Date("2026-11-20T00:00:00Z"), id: "d0" });
  });
});

describe("a refund", () => {
  const STRIPE: StripeConfig = { secretKey: "sk_test_stubstubstubstub", publishableKey: null };

  async function giftDb() {
    const db = fakeGiveDb();
    await db.donation.create({
      data: {
        id: "g1",
        status: "succeeded",
        stripePaymentIntentId: "pi_g1",
        giftCents: 1000,
        feeCents: 68,
        totalCents: 1068,
        coverFee: true,
        locale: "en",
        ipHash: "i",
        networkHash: "n",
        deviceHash: "d",
      },
    });
    return db;
  }

  it("reads its body strictly", () => {
    expect(
      parseRefundBody(
        JSON.stringify({ v: 1, donationId: "g1", requestKey: "refund-0001", reason: "duplicate" }),
      ),
    ).toMatchObject({ amountCents: null });
    expect(
      parseRefundBody(
        JSON.stringify({ v: 1, donationId: "g1", requestKey: "short", reason: "duplicate" }),
      ),
    ).toEqual({ invalid: "requestKey" });
    expect(
      parseRefundBody(
        JSON.stringify({ v: 1, donationId: "g1", requestKey: "refund-0001", reason: "because" }),
      ),
    ).toEqual({ invalid: "reason" });
    expect(
      parseRefundBody(
        JSON.stringify({
          v: 1,
          donationId: "g1",
          requestKey: "refund-0001",
          reason: "duplicate",
          extra: 1,
        }),
      ),
    ).toEqual({ invalid: "extra" });
    expect(
      parseRefundBody(
        JSON.stringify({
          v: 1,
          donationId: "g1",
          requestKey: "refund-0001",
          reason: "duplicate",
          amountCents: 0,
        }),
      ),
    ).toEqual({ invalid: "amountCents" });
  });

  it("refunds part, then the rest, idempotent on the request key", async () => {
    const db = await giftDb();
    let n = 0;
    const stripe = fakeStripe((call) => {
      n += 1;
      return {
        status: 200,
        body: { id: `re_${n}`, status: "succeeded", amount: Number(call.params.get("amount")) },
      };
    });
    const deps = { db: db as never, stripe: STRIPE, fetchImpl: stripe.fetchImpl };
    const part = await refundDonation(
      {
        v: 1,
        donationId: "g1",
        requestKey: "refund-0001",
        amountCents: 500,
        reason: "requested_by_customer",
      },
      deps,
    );
    expect(part.status).toBe(201);
    expect(stripe.calls[0]!.params.get("payment_intent")).toBe("pi_g1");
    expect(stripe.calls[0]!.params.get("amount")).toBe("500");
    expect(stripe.calls[0]!.headers["idempotency-key"]).toBe("viafidei-refund:refund-0001");
    const again = await refundDonation(
      {
        v: 1,
        donationId: "g1",
        requestKey: "refund-0001",
        amountCents: 500,
        reason: "requested_by_customer",
      },
      deps,
    );
    expect(again).toMatchObject({ status: 200, body: { duplicate: true } });
    expect(stripe.calls).toHaveLength(1);
    const tooMuch = await refundDonation(
      { v: 1, donationId: "g1", requestKey: "refund-0002", amountCents: 600, reason: "duplicate" },
      deps,
    );
    expect(tooMuch).toMatchObject({ status: 400, body: { field: "amountCents" } });
    const rest = await refundDonation(
      {
        v: 1,
        donationId: "g1",
        requestKey: "refund-0003",
        amountCents: null,
        reason: "fraudulent",
      },
      deps,
    );
    expect(rest.status).toBe(201);
    expect(stripe.calls[1]!.params.get("amount")).toBe("568");
    expect(stripe.calls[1]!.params.get("reason")).toBe("fraudulent");
    expect(db.donation.rows[0]).toMatchObject({ refundedCents: 1068 });
    if (rest.status === 201) expect(rest.body.donation.refundStatus).toBe("full");
    const none = await refundDonation(
      { v: 1, donationId: "g1", requestKey: "refund-0004", amountCents: null, reason: "duplicate" },
      deps,
    );
    expect(none).toMatchObject({ status: 409, body: { error: "not_refundable" } });
  });

  it("the same key for another amount is a conflict; an unknown gift is not found", async () => {
    const db = await giftDb();
    const stripe = fakeStripe(() => ({ status: 200, body: { id: "re_1", status: "pending" } }));
    const deps = { db: db as never, stripe: STRIPE, fetchImpl: stripe.fetchImpl };
    await refundDonation(
      { v: 1, donationId: "g1", requestKey: "refund-0001", amountCents: 100, reason: "duplicate" },
      deps,
    );
    expect(
      await refundDonation(
        {
          v: 1,
          donationId: "g1",
          requestKey: "refund-0001",
          amountCents: 200,
          reason: "duplicate",
        },
        deps,
      ),
    ).toMatchObject({ status: 409, body: { error: "conflict" } });
    expect(
      await refundDonation(
        {
          v: 1,
          donationId: "nope",
          requestKey: "refund-0009",
          amountCents: null,
          reason: "duplicate",
        },
        deps,
      ),
    ).toMatchObject({ status: 404 });
  });

  it("a Stripe outage leaves the refund to be retried with the same key", async () => {
    const db = await giftDb();
    const down = fakeStripe(() => ({ status: 500, body: {} }));
    const first = await refundDonation(
      { v: 1, donationId: "g1", requestKey: "refund-0001", amountCents: null, reason: "duplicate" },
      { db: db as never, stripe: STRIPE, fetchImpl: down.fetchImpl },
    );
    expect(first.status).toBe(503);
    expect(db.donation.rows[0]).toMatchObject({ refundedCents: 0 });
    const up = fakeStripe(() => ({ status: 200, body: { id: "re_ok", status: "succeeded" } }));
    const second = await refundDonation(
      { v: 1, donationId: "g1", requestKey: "refund-0001", amountCents: null, reason: "duplicate" },
      { db: db as never, stripe: STRIPE, fetchImpl: up.fetchImpl },
    );
    expect(second.status).toBe(201);
    expect(db.donationRefund.rows).toHaveLength(1);
  });
});
