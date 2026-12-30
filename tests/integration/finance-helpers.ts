// What the finance tests share: gifts, an admin at work, and a stand-in for the part of Stripe
// that refunds. Never Stripe itself.

import { randomBytes, randomUUID } from "node:crypto";
import type { Donation, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/client";
import type { RefundAdmin } from "@/lib/finance/refund";
import type { StripeConfig } from "@/lib/give/stripe";
import { fakeStripe } from "../give/fake-db";

/** A key nobody has: only its shape is looked at. */
export const STRIPE: StripeConfig = {
  secretKey: ["rk", "test", "0".repeat(24)].join("_"),
  publishableKey: null,
};

const tail = () => randomBytes(8).toString("hex");

/** A donation of $25 with the card fee covered, received unless told otherwise. */
export function gift(data: Partial<Prisma.DonationUncheckedCreateInput> = {}): Promise<Donation> {
  const createdAt = (data.createdAt as Date | undefined) ?? new Date();
  const status = data.status ?? "succeeded";
  return prisma.donation.create({
    data: {
      id: randomUUID(),
      status,
      giftCents: 2500,
      feeCents: 113,
      totalCents: 2613,
      coverFee: true,
      stripeFeeCents: 106,
      netCents: 2507,
      method: "card",
      cardBrand: "visa",
      stripePaymentIntentId: `pi_${tail()}`,
      stripeChargeId: `ch_${tail()}`,
      locale: "en",
      ipHash: "ip",
      networkHash: "network",
      deviceHash: "device",
      succeededAt: status === "succeeded" ? createdAt : null,
      ...data,
      createdAt,
    },
  });
}

export function admin(data: Partial<RefundAdmin> = {}): RefundAdmin {
  return { id: "super", name: "Super Admin", adminSessionId: randomUUID(), ...data };
}

/** Donations and their refunds go; the finance audit log cannot be emptied, which is its point. */
export async function clearGifts(): Promise<void> {
  await prisma.refundCode.deleteMany();
  await prisma.donationRefund.deleteMany();
  await prisma.donation.deleteMany();
  await prisma.rateLimitBucket.deleteMany();
}

/** How one POST for a refund goes: made and answered, made but the answer lost, or neither. */
export type Turn = "ok" | "lost" | "down" | { status: number; code?: string; type?: string };

/**
 * Stripe's refunds, with its idempotency: a key it knows is answered with the refund it made.
 * `turns` are used up one a POST, then every POST is "ok". `silent` stops it answering reads.
 */
export function refundsAt(options: { turns?: Turn[]; onPost?: () => Promise<void> | void } = {}) {
  const made: Record<string, unknown>[] = [];
  const byKey = new Map<string, Record<string, unknown>>();
  const disputes: Record<string, unknown>[] = [];
  const turns = [...(options.turns ?? [])];
  const state = { silent: false, forgetful: false };
  const lost = new Error("socket hang up");

  const stripe = fakeStripe((call) => {
    if (call.method === "GET") {
      if (state.silent) throw lost;
      const intent = call.params.get("payment_intent");
      const of = (all: Record<string, unknown>[]) => ({
        status: 200,
        body: { data: all.filter((one) => !intent || one.payment_intent === intent) },
      });
      if (call.path === "/v1/refunds") return of(made);
      if (call.path === "/v1/disputes") return of(disputes);
      return undefined;
    }
    const turn = turns.shift() ?? "ok";
    if (turn === "down") throw lost;
    if (typeof turn === "object") {
      return {
        status: turn.status,
        body: { error: { type: turn.type ?? "invalid_request_error", code: turn.code } },
      };
    }
    const key = call.headers["idempotency-key"]!;
    let refund = state.forgetful ? undefined : byKey.get(key);
    if (!refund) {
      refund = {
        id: `re_${tail()}`,
        object: "refund",
        payment_intent: call.params.get("payment_intent"),
        amount: Number(call.params.get("amount")),
        reason: call.params.get("reason"),
        status: "succeeded",
        metadata: { requestKey: call.params.get("metadata[requestKey]") },
      };
      made.push(refund);
      byKey.set(key, refund);
    }
    if (turn === "lost") throw lost;
    return { status: 200, body: refund };
  });

  const fetchImpl = (async (input: string | URL, init?: RequestInit) => {
    if (init?.method === "POST") await options.onPost?.();
    return stripe.fetchImpl(input, init);
  }) as typeof fetch;
  return {
    made,
    disputes,
    state,
    posts: () => stripe.calls.filter((call) => call.method === "POST"),
    deps: { stripe: STRIPE, fetchImpl, waitMs: 5_000 },
  };
}
