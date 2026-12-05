import { describe, expect, it, vi } from "vitest";
import { refreshGift, startGift, type GiveRequest } from "@/lib/give/intent";
import {
  FAILURES_TO_BLOCK,
  SITE_HOURLY_CEILING,
  checkGiveGuard,
  emailForRisk,
  addressForRisk,
  recordFailure,
  riskKeysFor,
  type Limiter,
} from "@/lib/give/risk";
import type { StripeConfig } from "@/lib/give/stripe";
import { fakeGiveDb, fakeStripe, type StripeCall } from "./fake-db";

// The whole gift flow against a stand-in Stripe: no request ever leaves the machine and
// no real payment can be made.

const STRIPE: StripeConfig = {
  secretKey: "sk_test_stubstubstubstub",
  publishableKey: "pk_test_stubstubstub",
};
const NOW = new Date("2026-11-28T12:00:00Z");

function request(overrides: Partial<GiveRequest> = {}): GiveRequest {
  return {
    giftCents: 1000,
    coverFee: true,
    email: "Emma.Dawson+give@gmail.com",
    locale: "en",
    paymentMethodId: "pm_stub12345678",
    radarSession: "rse_stub1234",
    formNonce: `nonce-${Math.random()}`,
    client: { ip: "203.0.113.7", userAgent: "Mozilla/5.0", deviceCredential: "d".repeat(64) },
    ...overrides,
  };
}

const allow: Limiter = async () => ({ ok: true });

function card(fingerprint = "fp_good", wallet: string | null = null) {
  return {
    id: "pm_stub12345678",
    type: "card",
    card: { brand: "visa", fingerprint, wallet: wallet ? { type: wallet } : null },
  };
}

function succeeded(call: StripeCall) {
  return {
    id: "pi_stub1",
    status: "succeeded",
    client_secret: "pi_stub1_secret_x",
    amount: Number(call.params.get("amount")),
    metadata: { product: "viafidei", donationId: call.params.get("metadata[donationId]") },
    latest_charge: {
      id: "ch_stub1",
      payment_method_details: {
        type: "card",
        card: { brand: "visa", fingerprint: "fp_good", wallet: { type: "apple_pay" } },
      },
    },
  };
}

describe("starting a gift", () => {
  it("charges the server's own total and asks Stripe for exactly the gift's PaymentIntent", async () => {
    const db = fakeGiveDb();
    const stripe = fakeStripe((call) => {
      if (call.method === "GET" && call.path.startsWith("/v1/payment_methods/"))
        return { status: 200, body: card() };
      if (call.method === "POST" && call.path === "/v1/payment_intents")
        return { status: 200, body: succeeded(call) };
      return undefined;
    });
    const result = await startGift(request(), {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      limit: allow,
      now: () => NOW,
    });
    expect(result.outcome).toBe("succeeded");
    const create = stripe.calls.find((c) => c.path === "/v1/payment_intents")!;
    const p = create.params;
    expect(p.get("amount")).toBe("1068");
    expect(p.get("currency")).toBe("usd");
    expect(p.get("confirm")).toBe("true");
    expect(p.get("payment_method")).toBe("pm_stub12345678");
    // Only the server's key can confirm it: a client secret can never try another card.
    expect(p.get("confirmation_method")).toBe("manual");
    expect(p.get("payment_method_types[0]")).toBe("card");
    expect(p.has("payment_method_types[1]")).toBe(false);
    expect([...p.keys()].some((k) => k.startsWith("automatic_payment_methods"))).toBe(false);
    expect(p.get("description")).toBe("Gift to Via Fidei (not tax-deductible)");
    // The Via Fidei account's descriptor is already VIA FIDEI (owner): no suffix at all.
    expect([...p.keys()].some((k) => k.startsWith("statement_descriptor"))).toBe(false);
    expect(p.get("receipt_email")).toBe("Emma.Dawson+give@gmail.com");
    expect(p.get("radar_options[session]")).toBe("rse_stub1234");
    expect(p.get("payment_method_options[card][request_three_d_secure]")).toBe("automatic");
    expect(p.get("metadata[product]")).toBe("viafidei");
    expect(p.get("metadata[kind]")).toBe("donation");
    expect(p.get("metadata[giftCents]")).toBe("1000");
    expect(p.get("metadata[feeCents]")).toBe("68");
    expect(p.get("metadata[coverFee]")).toBe("true");
    expect(p.get("metadata[locale]")).toBe("en");
    expect(create.headers["idempotency-key"]).toMatch(/^viafidei-give:/);
    expect(create.headers.authorization).toBe(`Bearer ${STRIPE.secretKey}`);

    const row = db.donation.rows[0]!;
    expect(row).toMatchObject({
      status: "succeeded",
      giftCents: 1000,
      feeCents: 68,
      totalCents: 1068,
      stripePaymentIntentId: "pi_stub1",
      stripeChargeId: "ch_stub1",
      method: "apple_pay",
      cardBrand: "visa",
      receiptRequested: true,
      riskFlag: false,
    });
    // Only digests: no address, email or card anywhere in the row.
    const stored = JSON.stringify(row);
    expect(stored).not.toContain("203.0.113.7");
    expect(stored.toLowerCase()).not.toContain("emma");
    expect(stored).not.toContain("fp_good");
  });

  it("without the fee line charges the gift alone and sends no receipt address when none is given", async () => {
    const db = fakeGiveDb();
    const stripe = fakeStripe((call) =>
      call.path.startsWith("/v1/payment_methods/")
        ? { status: 200, body: card() }
        : { status: 200, body: succeeded(call) },
    );
    await startGift(request({ coverFee: false, email: null }), {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      limit: allow,
      now: () => NOW,
    });
    const p = stripe.calls.find((c) => c.path === "/v1/payment_intents")!.params;
    expect(p.get("amount")).toBe("1000");
    expect(p.get("metadata[feeCents]")).toBe("0");
    expect(p.has("receipt_email")).toBe(false);
  });

  it("a decline is one generic outcome, counted by the guard, and its PaymentIntent cancelled", async () => {
    const db = fakeGiveDb();
    const stripe = fakeStripe((call) => {
      if (call.path.startsWith("/v1/payment_methods/"))
        return { status: 200, body: card("fp_bad") };
      if (call.path === "/v1/payment_intents") {
        return {
          status: 402,
          body: {
            error: {
              type: "card_error",
              code: "card_declined",
              decline_code: "stolen_card",
              message: "Your card was declined.",
              payment_intent: {
                id: "pi_bad1",
                status: "requires_payment_method",
                latest_charge: "ch_bad1",
              },
            },
          },
        };
      }
      if (call.path.endsWith("/cancel"))
        return { status: 200, body: { id: "pi_bad1", status: "canceled" } };
      return undefined;
    });
    const result = await startGift(request(), {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      limit: allow,
      now: () => NOW,
    });
    expect(result.outcome).toBe("declined");
    // Nothing Stripe said about the decline is kept for the page (the route sends only
    // outcome, donationId and a fresh form note).
    expect(JSON.stringify(result)).not.toMatch(/stolen|card_declined|Your card/);
    expect(stripe.calls.some((c) => c.path === "/v1/payment_intents/pi_bad1/cancel")).toBe(true);
    expect(db.donation.rows[0]).toMatchObject({
      status: "failed",
      stripePaymentIntentId: "pi_bad1",
      failureCount: 1,
    });
    // The cancel was confirmed, so the row needs no further cancel.
    expect(db.donation.rows[0]!.reconciledAt).toEqual(NOW);
    const subjects = db.giftRiskEvent.rows
      .filter((r) => r.kind === "failure")
      .map((r) => r.subject)
      .sort();
    expect(subjects).toEqual(["card", "device", "email", "intent", "ip"]);
  });

  it("hands the browser a client secret only when the bank asks for 3-D Secure", async () => {
    const db = fakeGiveDb();
    const stripe = fakeStripe((call) => {
      if (call.path.startsWith("/v1/payment_methods/")) return { status: 200, body: card() };
      return {
        status: 200,
        body: {
          id: "pi_3ds",
          status: "requires_action",
          client_secret: "pi_3ds_secret_y",
          metadata: { product: "viafidei" },
        },
      };
    });
    const result = await startGift(request(), {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      limit: allow,
      now: () => NOW,
    });
    expect(result).toMatchObject({ outcome: "requires_action", clientSecret: "pi_3ds_secret_y" });

    const ok = await startGift(request(), {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: fakeStripe((call) =>
        call.path.startsWith("/v1/payment_methods/")
          ? { status: 200, body: card() }
          : { status: 200, body: succeeded(call) },
      ).fetchImpl,
      limit: allow,
      now: () => NOW,
    });
    expect(ok.clientSecret).toBeUndefined();
  });

  it("refuses a card that failed 3 times today before it is charged", async () => {
    const db = fakeGiveDb();
    const keys = riskKeysFor({ ip: "198.51.100.1" });
    const { riskHash } = await import("@/lib/give/risk");
    for (let i = 0; i < FAILURES_TO_BLOCK; i += 1) {
      await recordFailure(
        db as never,
        {
          key: `ch_${i}`,
          paymentIntentId: `pi_${i}`,
          giftCents: 100,
          keys: { ip: keys.ip, email: null, device: null, card: riskHash("card", "fp_hot") },
        },
        NOW,
      );
    }
    const stripe = fakeStripe((call) =>
      call.path.startsWith("/v1/payment_methods/")
        ? { status: 200, body: card("fp_hot") }
        : { status: 500, body: {} },
    );
    const result = await startGift(request(), {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      limit: allow,
      now: () => NOW,
    });
    expect(result.outcome).toBe("declined");
    expect(stripe.calls.some((c) => c.path === "/v1/payment_intents")).toBe(false);
  });

  it("is unavailable until the Stripe key is set, and never calls Stripe then", async () => {
    const result = await startGift(request(), {
      db: fakeGiveDb() as never,
      stripe: null,
      limit: allow,
    });
    expect(result.outcome).toBe("unavailable");
  });

  it("only ever looks up a card PaymentMethod", async () => {
    const stripe = fakeStripe(() => ({ status: 200, body: { id: "pm_x", type: "cashapp" } }));
    const result = await startGift(request(), {
      db: fakeGiveDb() as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      limit: allow,
      now: () => NOW,
    });
    expect(result.outcome).toBe("invalid");
  });

  it("flags a success from a source that failed earlier today", async () => {
    const db = fakeGiveDb();
    const req = request();
    const keys = riskKeysFor({
      ip: req.client.ip,
      email: req.email,
      deviceCredential: req.client.deviceCredential,
    });
    await recordFailure(
      db as never,
      {
        key: "ch_old",
        paymentIntentId: "pi_old",
        giftCents: 100,
        keys: { ip: keys.ip, email: null, device: null, card: null },
      },
      NOW,
    );
    const stripe = fakeStripe((call) =>
      call.path.startsWith("/v1/payment_methods/")
        ? { status: 200, body: card() }
        : { status: 200, body: succeeded(call) },
    );
    await startGift(req, {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      limit: allow,
      now: () => NOW,
    });
    expect(db.donation.rows[0]).toMatchObject({ status: "succeeded", riskFlag: true });
  });
});

describe("the card-testing guard", () => {
  const keys = riskKeysFor({
    ip: "203.0.113.9",
    email: "a@example.com",
    deviceCredential: "e".repeat(64),
  });

  it("blocks an address, an email or a card for 24 hours after 3 failures", async () => {
    const db = fakeGiveDb();
    for (let i = 0; i < 2; i += 1) {
      await recordFailure(
        db as never,
        {
          key: `c${i}`,
          paymentIntentId: `p${i}`,
          giftCents: 100,
          keys: { ip: keys.ip, email: null, device: null, card: null },
        },
        NOW,
      );
    }
    expect(await checkGiveGuard(db as never, keys, 1000, "n1", NOW, allow)).toEqual({ ok: true });
    await recordFailure(
      db as never,
      {
        key: "c2",
        paymentIntentId: "p2",
        giftCents: 100,
        keys: { ip: keys.ip, email: null, device: null, card: null },
      },
      NOW,
    );
    expect(await checkGiveGuard(db as never, keys, 1000, "n2", NOW, allow)).toEqual({
      ok: false,
      reason: "blocked",
    });
    expect(db.giftRiskEvent.rows.some((r) => r.kind === "block" && r.subject === "ip")).toBe(true);
    // Still blocked 23 hours after the third failure, free again after 24.
    const later = new Date(NOW.getTime() + 23 * 3_600_000);
    expect(await checkGiveGuard(db as never, keys, 1000, "n3", later, allow)).toMatchObject({
      ok: false,
    });
    const dayAfter = new Date(NOW.getTime() + 24 * 3_600_000 + 1000);
    expect(await checkGiveGuard(db as never, keys, 1000, "n4", dayAfter, allow)).toEqual({
      ok: true,
    });
  });

  it("the same failure seen twice counts once", async () => {
    const db = fakeGiveDb();
    for (let i = 0; i < 5; i += 1) {
      await recordFailure(
        db as never,
        {
          key: "same",
          paymentIntentId: "p",
          giftCents: 100,
          keys: { ip: keys.ip, email: null, device: null, card: null },
        },
        NOW,
      );
    }
    expect(db.giftRiskEvent.rows.filter((r) => r.subject === "ip")).toHaveLength(1);
  });

  it("treats a burst of small gifts from one source as testing", async () => {
    const db = fakeGiveDb();
    for (let i = 0; i < 3; i += 1) {
      await db.donation.create({
        data: {
          id: `d${i}`,
          giftCents: 100,
          feeCents: 0,
          totalCents: 100,
          coverFee: false,
          locale: "en",
          ipHash: keys.ip,
          networkHash: keys.network,
          deviceHash: keys.device,
          createdAt: NOW,
        },
      });
    }
    expect(await checkGiveGuard(db as never, keys, 200, "n", NOW, allow)).toEqual({
      ok: false,
      reason: "small_burst",
    });
    // A larger gift from the same place is not small.
    expect(await checkGiveGuard(db as never, keys, 2500, "n2", NOW, allow)).toEqual({ ok: true });
  });

  it("pauses giving for everyone at the site-wide hourly ceiling, and fails closed", async () => {
    const db = fakeGiveDb();
    for (let i = 0; i < SITE_HOURLY_CEILING; i += 1) {
      db.donation.rows.push({
        id: `x${i}`,
        giftCents: 2500,
        createdAt: new Date(NOW.getTime() - 60_000),
      });
    }
    expect(await checkGiveGuard(db as never, keys, 2500, "n", NOW, allow)).toEqual({
      ok: false,
      reason: "paused",
    });
    const broken = {
      ...fakeGiveDb(),
      donation: { count: vi.fn().mockRejectedValue(new Error("db down")) },
    };
    expect(await checkGiveGuard(broken as never, keys, 2500, "n", NOW, allow)).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });

  it("emails the owner once when the ceiling pauses giving", async () => {
    const db = fakeGiveDb();
    for (let i = 0; i < SITE_HOURLY_CEILING; i += 1) {
      db.donation.rows.push({
        id: `x${i}`,
        giftCents: 2500,
        createdAt: new Date(NOW.getTime() - 60_000),
      });
    }
    const alert = vi.fn().mockResolvedValue(undefined);
    const result = await startGift(request(), {
      db: db as never,
      stripe: STRIPE,
      limit: allow,
      now: () => NOW,
      alertCeiling: alert,
    });
    expect(result.outcome).toBe("paused");
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it("holds each address, email and device to 5 gifts an hour, and each form copy to one", async () => {
    const buckets = new Map<string, number>();
    const limit: Limiter = async (key, policy) => {
      const n = (buckets.get(key) ?? 0) + 1;
      buckets.set(key, n);
      return { ok: n <= policy.max };
    };
    const db = fakeGiveDb();
    for (let i = 0; i < 5; i += 1) {
      expect(await checkGiveGuard(db as never, keys, 2500, `form${i}`, NOW, limit)).toEqual({
        ok: true,
      });
    }
    expect(await checkGiveGuard(db as never, keys, 2500, "form6", NOW, limit)).toEqual({
      ok: false,
      reason: "source_hour",
    });
    expect(await checkGiveGuard(db as never, keys, 2500, "form0", NOW, limit)).toEqual({
      ok: false,
      reason: "form_reused",
    });
    // Another visitor elsewhere is not held by the first one's count.
    const other = riskKeysFor({ ip: "192.0.2.50", deviceCredential: "f".repeat(64) });
    expect(await checkGiveGuard(db as never, other, 2500, "formX", NOW, limit)).toEqual({
      ok: true,
    });
  });

  it("folds an email's variations and an IPv6 address's /64", () => {
    expect(emailForRisk("E.M.M.A+test@GoogleMail.com")).toBe("emma@gmail.com");
    expect(emailForRisk("emma+x@example.com")).toBe("emma@example.com");
    expect(addressForRisk("2001:db8:1:2:aaaa::1").address).toBe("2001:db8:1:2::/64");
    expect(addressForRisk("::ffff:203.0.113.7").address).toBe("203.0.113.7");
    expect(riskKeysFor({ ip: "2001:db8:1:2::5" }).ip).toBe(
      riskKeysFor({ ip: "2001:db8:1:2::9" }).ip,
    );
  });
});

describe("the thank-you page's check", () => {
  it("asks Stripe for the gift's own PaymentIntent and writes down the outcome", async () => {
    const db = fakeGiveDb();
    await db.donation.create({
      data: {
        id: "11111111-1111-4111-8111-111111111111",
        status: "requires_action",
        stripePaymentIntentId: "pi_t",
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
    const stripe = fakeStripe(() => ({
      status: 200,
      body: {
        id: "pi_t",
        status: "succeeded",
        metadata: { product: "viafidei", donationId: "11111111-1111-4111-8111-111111111111" },
        latest_charge: { id: "ch_t" },
      },
    }));
    const gift = await refreshGift("11111111-1111-4111-8111-111111111111", {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      now: () => NOW,
    });
    expect(gift).toEqual({ status: "succeeded", giftCents: 1000, totalCents: 1068 });
    expect(stripe.calls[0]!.path).toBe("/v1/payment_intents/pi_t");
    expect(db.donation.rows[0]).toMatchObject({ status: "succeeded", stripeChargeId: "ch_t" });
  });

  it("does not believe a PaymentIntent that is not this gift's", async () => {
    const db = fakeGiveDb();
    await db.donation.create({
      data: {
        id: "22222222-2222-4222-8222-222222222222",
        status: "processing",
        stripePaymentIntentId: "pi_u",
        giftCents: 1000,
        feeCents: 0,
        totalCents: 1000,
        coverFee: false,
        locale: "en",
        ipHash: "i",
        networkHash: "n",
        deviceHash: "d",
      },
    });
    const stripe = fakeStripe(() => ({
      status: 200,
      body: {
        id: "pi_u",
        status: "succeeded",
        metadata: { product: "viafidei", donationId: "other" },
      },
    }));
    const gift = await refreshGift("22222222-2222-4222-8222-222222222222", {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      now: () => NOW,
    });
    expect(gift?.status).toBe("processing");
  });

  const giftRow = (id: string, extra: Record<string, unknown>) => ({
    id,
    giftCents: 1000,
    feeCents: 68,
    totalCents: 1068,
    coverFee: true,
    locale: "en",
    ipHash: "i",
    networkHash: "n",
    deviceHash: "d",
    ...extra,
  });

  it("confirms with the server's key once the donor finished 3-D Secure", async () => {
    const id = "33333333-3333-4333-8333-333333333333";
    const db = fakeGiveDb();
    await db.donation.create({
      data: giftRow(id, { status: "requires_action", stripePaymentIntentId: "pi_m" }),
    });
    const stripe = fakeStripe((call) => {
      if (call.method === "GET")
        return {
          status: 200,
          body: { id: "pi_m", status: "requires_confirmation", metadata: { donationId: id } },
        };
      if (call.path === "/v1/payment_intents/pi_m/confirm")
        return {
          status: 200,
          body: {
            id: "pi_m",
            status: "succeeded",
            metadata: { donationId: id },
            latest_charge: { id: "ch_m" },
          },
        };
      return undefined;
    });
    const gift = await refreshGift(id, {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      now: () => NOW,
    });
    expect(gift?.status).toBe("succeeded");
    const confirm = stripe.calls.find((c) => c.path.endsWith("/confirm"))!;
    expect(confirm.method).toBe("POST");
    expect(confirm.headers["idempotency-key"]).toBe("viafidei-give-confirm:pi_m");
    expect(db.donation.rows[0]).toMatchObject({ status: "succeeded", stripeChargeId: "ch_m" });
  });

  it("cancels a 3-D Secure gift that failed or asks for a second step", async () => {
    const id = "44444444-4444-4444-8444-444444444444";
    const db = fakeGiveDb();
    await db.donation.create({
      data: giftRow(id, { status: "requires_action", stripePaymentIntentId: "pi_n" }),
    });
    const stripe = fakeStripe((call) => {
      if (call.method === "GET")
        return {
          status: 200,
          body: { id: "pi_n", status: "requires_payment_method", metadata: { donationId: id } },
        };
      if (call.path.endsWith("/cancel"))
        return { status: 200, body: { id: "pi_n", status: "canceled" } };
      return undefined;
    });
    const gift = await refreshGift(id, {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: stripe.fetchImpl,
      now: () => NOW,
    });
    expect(gift?.status).toBe("failed");
    expect(stripe.calls.some((c) => c.path === "/v1/payment_intents/pi_n/cancel")).toBe(true);
    expect(db.donation.rows[0]).toMatchObject({ status: "failed", reconciledAt: NOW });

    const again = "55555555-5555-4555-8555-555555555555";
    await db.donation.create({
      data: giftRow(again, { status: "requires_action", stripePaymentIntentId: "pi_o" }),
    });
    const second = fakeStripe((call) => {
      if (call.method === "GET")
        return {
          status: 200,
          body: { id: "pi_o", status: "requires_confirmation", metadata: { donationId: again } },
        };
      if (call.path.endsWith("/confirm"))
        return {
          status: 200,
          body: { id: "pi_o", status: "requires_action", metadata: { donationId: again } },
        };
      if (call.path.endsWith("/cancel"))
        return { status: 200, body: { id: "pi_o", status: "canceled" } };
      return undefined;
    });
    const result = await refreshGift(again, {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: second.fetchImpl,
      now: () => NOW,
    });
    expect(result?.status).toBe("canceled");
    expect(second.calls.some((c) => c.path === "/v1/payment_intents/pi_o/cancel")).toBe(true);
  });

  it("retries the cancel of a failed gift whose PaymentIntent was not cancelled", async () => {
    const id = "66666666-6666-4666-8666-666666666666";
    const db = fakeGiveDb();
    await db.donation.create({
      data: giftRow(id, { status: "failed", stripePaymentIntentId: "pi_f", reconciledAt: null }),
    });
    const down = fakeStripe(() => ({ status: 500, body: {} }));
    await refreshGift(id, { db: db as never, stripe: STRIPE, fetchImpl: down.fetchImpl });
    expect(db.donation.rows[0]!.reconciledAt ?? null).toBeNull();
    const up = fakeStripe((call) =>
      call.path === "/v1/payment_intents/pi_f/cancel"
        ? { status: 200, body: { id: "pi_f", status: "canceled" } }
        : undefined,
    );
    const gift = await refreshGift(id, {
      db: db as never,
      stripe: STRIPE,
      fetchImpl: up.fetchImpl,
      now: () => NOW,
    });
    expect(gift?.status).toBe("failed");
    expect(db.donation.rows[0]).toMatchObject({ reconciledAt: NOW });
    // Cancelled once known: no more calls.
    const later = fakeStripe(() => undefined);
    await refreshGift(id, { db: db as never, stripe: STRIPE, fetchImpl: later.fetchImpl });
    expect(later.calls).toHaveLength(0);
  });
});
