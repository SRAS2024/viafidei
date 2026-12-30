// Integration: refunding a donation, against a real Postgres and a stand-in for Stripe: the
// emailed code, whole and partial refunds, what is refused, and above all that nothing a
// person, a network or Stripe does can refund a donor twice.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).

import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("options", "-c timezone=UTC");
  process.env.DATABASE_URL = url.toString();
});

const mail: { to: string; subject: string; textBody: string }[] = [];
let mailWorks = true;
vi.mock("@/lib/email/resend", async (original) => ({
  ...(await original<object>()),
  sendTransactionalEmail: async (message: (typeof mail)[number]) => {
    if (!mailWorks) return { ok: false, reason: "down" };
    mail.push(message);
    return { ok: true, delivery: "sent" };
  },
}));

import { prisma } from "@/lib/db/client";
import { GIFT_RECORD_RETENTION_DAYS, pruneOldGiftRecords } from "@/lib/data/retention";
import { checkRefund, refundGift, type RefundAdmin, type RefundAsk } from "@/lib/finance/refund";
import { sendRefundCode } from "@/lib/finance/refund-code";
import { LIVE_TIMEOUT_MS } from "@/lib/finance/stripe-live";
import { applyRefund } from "@/lib/give/reconcile";
import { admin, clearGifts, gift, refundsAt } from "./finance-helpers";

const OWNER = "owner@example.com";

beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", OWNER);
  mail.length = 0;
  mailWorks = true;
  await clearGifts();
});
afterEach(() => vi.useRealTimers());
afterAll(async () => {
  vi.unstubAllEnvs();
  await clearGifts();
  await prisma.$disconnect();
});

/** The six digits from the email a fresh code came in. */
async function code(who: RefundAdmin, donation: { id: string }): Promise<string> {
  const row = await prisma.donation.findUniqueOrThrow({ where: { id: donation.id } });
  expect(await sendRefundCode(who, row)).toBe("sent");
  return /\b(\d{6})\b/.exec(mail.at(-1)!.textBody)![1]!;
}
async function ask(
  who: RefundAdmin,
  donation: { id: string },
  more: Partial<RefundAsk> = {},
): Promise<RefundAsk> {
  return {
    donationId: donation.id,
    amountCents: null,
    reason: "duplicate",
    code: more.code ?? (await code(who, donation)),
    ...more,
  };
}
const now = (id: string) =>
  prisma.donation.findUniqueOrThrow({
    where: { id },
    include: { refunds: { orderBy: { createdAt: "asc" } } },
  });
const log = async (donationId: string) =>
  (
    await prisma.financeAuditEvent.findMany({
      where: { donationId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    })
  ).map((event) => `${event.action} by ${event.adminName}`);

describe("the code", () => {
  it("goes to the admin's own address, and says which donation it is for", async () => {
    const given = await gift();
    await code(admin(), given);
    expect(mail).toHaveLength(1);
    expect(mail[0]).toMatchObject({ to: OWNER, subject: "Confirm a refund" });
    expect(mail[0]!.textBody).toContain("$26.13");
    // Only its keyed digest is kept.
    const row = await prisma.refundCode.findFirstOrThrow();
    expect(JSON.stringify(row)).not.toContain(/\b(\d{6})\b/.exec(mail[0]!.textBody)![1]!);
  });

  it("is refused when it is wrong, for another donation, from another browser or too late", async () => {
    const [given, other] = [await gift(), await gift()];
    const me = admin();
    const stripe = refundsAt();
    const right = await code(me, given);
    const wrong = right === "000000" ? "000001" : "000000";
    const tried = await Promise.all([
      refundGift(await ask(me, given, { code: wrong }), me, stripe.deps),
      refundGift(await ask(me, given, { code: "" }), me, stripe.deps),
      refundGift(await ask(me, other, { code: right }), me, stripe.deps),
      refundGift(await ask(me, given, { code: right }), admin(), stripe.deps),
      refundGift(await ask(me, given, { code: right }), me, {
        ...stripe.deps,
        now: () => new Date(Date.now() + 11 * 60_000),
      }),
    ]);
    expect(tried).toEqual(["code", "code", "code", "code", "code"]);
    expect(stripe.posts()).toHaveLength(0);
    expect(await log(given.id)).toEqual(Array(4).fill("refund.code_refused by Super Admin"));
    // The right one, spaced as a person might type it, still works.
    const spaced = `${right.slice(0, 3)} ${right.slice(3)}`;
    expect(await refundGift(await ask(me, given, { code: spaced }), me, stripe.deps)).toBe(
      "refunded",
    );
  });

  it("stops after five tries, even for the right one", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt();
    const right = await code(me, given);
    const wrong = right === "000000" ? "000001" : "000000";
    for (let i = 0; i < 5; i += 1) {
      await refundGift(await ask(me, given, { code: wrong }), me, stripe.deps);
    }
    expect(await refundGift(await ask(me, given, { code: right }), me, stripe.deps)).toBe("code");
    expect(stripe.posts()).toHaveLength(0);
  });

  it("is limited to five in fifteen minutes, and an email that fails is said", async () => {
    const given = await gift();
    const me = admin();
    mailWorks = false;
    expect(await sendRefundCode(me, given)).toBe("email");
    mailWorks = true;
    for (let i = 0; i < 4; i += 1) expect(await sendRefundCode(me, given)).toBe("sent");
    expect(await sendRefundCode(me, given)).toBe("rate");
  });
});

describe("a refund", () => {
  it("of everything asks Stripe once, after it is written down", async () => {
    const given = await gift();
    const me = admin({ id: "super", name: "Super Admin" });
    const before: unknown[] = [];
    const stripe = refundsAt({
      onPost: async () => {
        before.push(
          await log(given.id),
          (await now(given.id)).refunds.map((r) => r.status),
        );
      },
    });
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("refunded");

    expect(before).toEqual([["refund.asked by Super Admin"], ["pending"]]);
    expect(stripe.posts()).toHaveLength(1);
    const { params, headers } = stripe.posts()[0]!;
    const row = await now(given.id);
    const [refund] = row.refunds;
    expect(Object.fromEntries(params)).toEqual({
      payment_intent: given.stripePaymentIntentId,
      amount: "2613",
      reason: "duplicate",
      "metadata[product]": "viafidei",
      "metadata[donationId]": given.id,
      "metadata[requestKey]": refund!.requestKey,
    });
    expect(headers["idempotency-key"]).toBe(`viafidei-refund:${refund!.requestKey}`);
    expect(refund).toMatchObject({
      amountCents: 2613,
      status: "succeeded",
      source: "console",
      requestedBy: "super",
      stripeRefundId: stripe.made[0]!.id,
    });
    expect(row.refundedCents).toBe(2613);
    expect(await log(given.id)).toEqual([
      "refund.asked by Super Admin",
      "refund.done by Super Admin",
    ]);
  });

  it("of a part leaves the rest, and never more than the rest", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt();
    expect(await refundGift(await ask(me, given, { amountCents: 1000 }), me, stripe.deps)).toBe(
      "refunded",
    );
    expect((await now(given.id)).refundedCents).toBe(1000);

    const second = await code(me, given);
    expect(
      await refundGift(await ask(me, given, { amountCents: 1614, code: second }), me, stripe.deps),
    ).toBe("amount");
    // Nothing came of that, so the same code still confirms the right amount.
    expect(
      await refundGift(await ask(me, given, { amountCents: 1613, code: second }), me, stripe.deps),
    ).toBe("refunded");
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("not_refundable");
    expect(stripe.posts().map((call) => call.params.get("amount"))).toEqual(["1000", "1613"]);
    expect((await now(given.id)).refundedCents).toBe(2613);
  });

  it("is refused for a donation that is disputed, not completed or unknown", async () => {
    const me = admin();
    const stripe = refundsAt();
    for (const data of [
      { disputed: true, disputeStatus: "won" },
      { status: "failed" },
      { status: "processing" },
      { stripePaymentIntentId: null },
    ]) {
      const given = await gift(data);
      expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("not_refundable");
      expect((await now(given.id)).refunds).toHaveLength(0);
    }
    const nobody = { donationId: randomUUID(), amountCents: null, reason: "duplicate" } as const;
    expect(await refundGift({ ...nobody, code: "123456" }, me, stripe.deps)).toBe("not_found");
    expect(stripe.posts()).toHaveLength(0);
  });

  it("is not sent when it cannot be written down first", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt();
    const asked = await ask(me, given);
    await prisma.$executeRaw`ALTER TABLE "FinanceAuditEvent" ADD CONSTRAINT "test_full" CHECK (false) NOT VALID`;
    try {
      await expect(refundGift(asked, me, stripe.deps)).rejects.toThrow();
    } finally {
      await prisma.$executeRaw`ALTER TABLE "FinanceAuditEvent" DROP CONSTRAINT "test_full"`;
    }
    expect(stripe.posts()).toHaveLength(0);
    expect((await now(given.id)).refunds).toHaveLength(0);
    expect(await refundGift(asked, me, stripe.deps)).toBe("refunded");
  });
});

describe("never twice", () => {
  it("the button pressed twice at once is one refund, and both hear how it went", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt({ onPost: () => new Promise((done) => setTimeout(done, 300)) });
    const asked = await ask(me, given, { amountCents: 500 });
    const states = await Promise.all([1, 2, 3].map(() => refundGift(asked, me, stripe.deps)));
    expect(states).toEqual(["refunded", "refunded", "refunded"]);
    expect(stripe.posts()).toHaveLength(1);
    expect((await now(given.id)).refundedCents).toBe(500);
    // Sent once more later (the browser's Back button), it is still that refund.
    expect(await refundGift(asked, me, stripe.deps)).toBe("refunded");
    // The code confirms no other amount and no other reason.
    expect(await refundGift({ ...asked, amountCents: 600 }, me, stripe.deps)).toBe("code");
    expect(await refundGift({ ...asked, reason: "fraudulent" }, me, stripe.deps)).toBe("code");
    expect(stripe.posts()).toHaveLength(1);
  });

  it("the same press after everything was refunded still hears that it was", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt();
    const asked = await ask(me, given);
    expect(await refundGift(asked, me, stripe.deps)).toBe("refunded");
    expect(await refundGift(asked, me, stripe.deps)).toBe("refunded");
    expect(stripe.posts()).toHaveLength(1);
  });

  it("two admins at once refund no more than there was", async () => {
    const given = await gift();
    const [one, two] = [admin(), admin({ id: "super" })];
    const stripe = refundsAt({ onPost: () => new Promise((done) => setTimeout(done, 100)) });
    const asks = [await ask(one, given), await ask(two, given)];
    const states = await Promise.all([
      refundGift(asks[0]!, one, stripe.deps),
      refundGift(asks[1]!, two, stripe.deps),
    ]);
    expect(states).toContain("refunded");
    expect(stripe.made).toHaveLength(1);
    expect((await now(given.id)).refundedCents).toBe(2613);
  });

  it("an answer lost once is asked for again under the same key", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt({ turns: ["lost"] });
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("refunded");
    const keys = stripe.posts().map((call) => call.headers["idempotency-key"]);
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(1);
    expect(stripe.made).toHaveLength(1);
  });

  it.each([
    ["no answer at all", "down"],
    ["a 500", { status: 500, type: "api_error" }],
    ["a key still being worked on", { status: 409, type: "invalid_request_error" }],
    ["a key known with other words", { status: 400, type: "idempotency_error" }],
    ["too many requests", { status: 429, type: "invalid_request_error" }],
  ] as const)("%s twice leaves it waiting, never failed", async (_, turn) => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt({ turns: [turn, turn] });
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("unknown");
    const row = await now(given.id);
    expect(row.refunds).toMatchObject([{ status: "pending", stripeRefundId: null }]);
    expect(row.refundedCents).toBe(0);
    expect(await log(given.id)).toEqual([
      "refund.asked by Super Admin",
      "refund.unknown by Super Admin",
    ]);
  });

  it("a key turned away on the second send leaves it waiting: the first may have been made", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt({ turns: ["lost", { status: 403 }] });
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("unknown");
    expect((await now(given.id)).refunds[0]).toMatchObject({ status: "pending" });
  });

  it("a new refund first settles the waiting one, and refunds nothing more if it was made", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt({ turns: ["lost", "lost"] });
    expect(await refundGift(await ask(me, given, { amountCents: 700 }), me, stripe.deps)).toBe(
      "unknown",
    );
    const later = await ask(me, given, { amountCents: 900 });
    expect(await refundGift(later, me, stripe.deps)).toBe("earlier");
    expect(stripe.made).toHaveLength(1);
    expect((await now(given.id)).refundedCents).toBe(700);
    // That code went with it.
    expect(await refundGift(later, me, stripe.deps)).toBe("code");
    expect(stripe.made).toHaveLength(1);
  });
});

describe("Check the refund again", () => {
  async function waiting(turns: Parameters<typeof refundsAt>[0]) {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt(turns);
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("unknown");
    return { given, me, stripe };
  }

  it("finds the refund at Stripe by its key and sends nothing", async () => {
    const { given, me, stripe } = await waiting({ turns: ["lost", "lost"] });
    // A day later Stripe has forgotten the key; what it made still carries it.
    stripe.state.forgetful = true;
    expect(await checkRefund(given.id, me, stripe.deps)).toBe("refunded");
    expect(stripe.posts()).toHaveLength(2);
    expect(stripe.made).toHaveLength(1);
    expect((await now(given.id)).refundedCents).toBe(2613);
    expect((await log(given.id)).at(-1)).toBe("refund.done by Super Admin");
    expect(await checkRefund(given.id, me, stripe.deps)).toBe("none_waiting");
  });

  it("sends the same refund again when Stripe never got it", async () => {
    const { given, me, stripe } = await waiting({ turns: ["down", "down"] });
    expect(stripe.made).toHaveLength(0);
    expect(await checkRefund(given.id, me, stripe.deps)).toBe("refunded");
    const keys = stripe.posts().map((call) => call.headers["idempotency-key"]);
    expect(new Set(keys).size).toBe(1);
    expect(stripe.made).toHaveLength(1);
  });

  it("stays waiting while Stripe does not answer, and asks for nothing", async () => {
    const { given, me, stripe } = await waiting({ turns: ["down", "down"] });
    stripe.state.silent = true;
    expect(await checkRefund(given.id, me, stripe.deps)).toBe("unknown");
    expect(stripe.posts()).toHaveLength(2);
  });

  it("waits six seconds for Stripe to say whether it has it, like any other read", async () => {
    const { given, me, stripe } = await waiting({ turns: ["down", "down"] });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let hang!: typeof fetch;
    const asked = new Promise<unknown>((resolve) => {
      hang = ((_url: string, init: RequestInit) =>
        new Promise((_, reject) => {
          init.signal!.addEventListener("abort", () => reject(new Error("aborted")));
          resolve(init.method);
        })) as unknown as typeof fetch;
    });
    const checking = checkRefund(given.id, me, { ...stripe.deps, fetchImpl: hang });
    expect(await asked).toBe("GET");
    await vi.advanceTimersByTimeAsync(LIVE_TIMEOUT_MS);
    expect(await checking).toBe("unknown");
    expect(stripe.posts()).toHaveLength(2);
  });

  it("closes one Stripe refuses, and a new refund can be made", async () => {
    const { given, me, stripe } = await waiting({
      turns: ["down", "down", { status: 400, code: "resource_missing" }],
    });
    expect(await checkRefund(given.id, me, stripe.deps)).toBe("not_made");
    expect((await now(given.id)).refunds[0]).toMatchObject({ status: "failed" });
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("refunded");
    expect((await now(given.id)).refundedCents).toBe(2613);
  });

  it("is settled by the ten-minute check too, written down once", async () => {
    const { given, me, stripe } = await waiting({ turns: ["lost", "lost"] });
    for (let i = 0; i < 2; i += 1) await applyRefund(prisma, stripe.made[0]!, new Date());
    expect((await now(given.id)).refunds).toHaveLength(1);
    expect((await log(given.id)).slice(-1)).toEqual(["refund.done by The site"]);
    expect(await checkRefund(given.id, me, stripe.deps)).toBe("none_waiting");
    // The bank sends the money back days later.
    await applyRefund(prisma, { ...stripe.made[0]!, status: "failed" }, new Date());
    expect((await now(given.id)).refundedCents).toBe(0);
    expect((await log(given.id)).slice(-1)).toEqual(["refund.failed by The site"]);
  });
});

describe("a refund Stripe refuses", () => {
  it("is failed, with nothing refunded, and can be tried again", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt({ turns: [{ status: 400, code: "insufficient_funds" }] });
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("failed");
    expect(await now(given.id)).toMatchObject({
      refundedCents: 0,
      refunds: [{ status: "failed", stripeRefundId: null }],
    });
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("refunded");
  });

  it("because it was refunded in the Dashboard brings that refund in", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt({ turns: [{ status: 400, code: "charge_already_refunded" }] });
    stripe.made.push({
      id: "re_dashboard",
      payment_intent: given.stripePaymentIntentId,
      amount: 2613,
      status: "succeeded",
    });
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("not_refundable");
    const row = await now(given.id);
    expect(row.refundedCents).toBe(2613);
    expect(row.refunds.map((r) => [r.source, r.status])).toEqual(
      expect.arrayContaining([
        ["console", "failed"],
        ["stripe", "succeeded"],
      ]),
    );
  });

  it("because it is disputed marks it so", async () => {
    const given = await gift();
    const me = admin();
    const stripe = refundsAt({ turns: [{ status: 400, code: "charge_disputed" }] });
    stripe.disputes.push({
      id: "dp_1",
      payment_intent: given.stripePaymentIntentId,
      amount: 2613,
      status: "needs_response",
    });
    expect(await refundGift(await ask(me, given), me, stripe.deps)).toBe("not_refundable");
    expect(await now(given.id)).toMatchObject({ disputed: true, disputeStatus: "needs_response" });
  });
});

describe("the finance audit log", () => {
  it("takes new rows only, and lets go of one after seven years", async () => {
    const DAY = 24 * 60 * 60 * 1000;
    const row = (age: number) =>
      prisma.financeAuditEvent.create({
        data: {
          adminName: "Emma Dawson",
          action: "export.report",
          createdAt: new Date(Date.now() - age * DAY),
        },
      });
    const [fresh, old] = [await row(0), await row(GIFT_RECORD_RETENTION_DAYS + 3)];
    await expect(
      prisma.financeAuditEvent.update({ where: { id: fresh.id }, data: { adminName: "Nobody" } }),
    ).rejects.toThrow(/only added/);
    await expect(prisma.financeAuditEvent.delete({ where: { id: fresh.id } })).rejects.toThrow(
      /only added/,
    );
    await pruneOldGiftRecords();
    const left = await prisma.financeAuditEvent.findMany({
      where: { id: { in: [fresh.id, old.id] } },
    });
    expect(left.map((event) => event.id)).toEqual([fresh.id]);
  });
});
