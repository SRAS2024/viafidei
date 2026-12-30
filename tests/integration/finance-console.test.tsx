// Integration: the Finances pages and their routes, against a real Postgres, as an admin
// signed in the real way sees them, with a stand-in for Stripe: the sums, the list and its
// search, a refund from the button to the sentence, the files, who may see any of it, and
// that every page reads well when it is empty or Stripe is silent.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).

import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

vi.hoisted(() => {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("options", "-c timezone=UTC");
  process.env.DATABASE_URL = url.toString();
});

let jar: FakeCookieJar = createCookieJar();
vi.mock("next/headers", () => ({ cookies: async () => jar, headers: async () => new Headers() }));
const mail: { to: string; subject: string; textBody: string }[] = [];
vi.mock("@/lib/email/resend", async (original) => ({
  ...(await original<object>()),
  isEmailConfigured: () => true,
  sendTransactionalEmail: async (message: (typeof mail)[number]) => {
    mail.push(message);
    return { ok: true, delivery: "sent" };
  },
}));
vi.mock("@/lib/admin-worker/request-defender", () => ({
  defendFailedAdminLogin: async () => undefined,
  defendConfirmedBruteForce: async () => undefined,
  defendUnauthorizedMutation: async () => undefined,
}));

import AuditPage from "@/app/admin/finance/audit/page";
import DepositPage from "@/app/admin/finance/deposits/[id]/page";
import DepositsPage from "@/app/admin/finance/deposits/page";
import DisputesPage from "@/app/admin/finance/disputes/page";
import DonationPage from "@/app/admin/finance/donations/[id]/page";
import DonationsPage from "@/app/admin/finance/donations/page";
import FinancePage from "@/app/admin/finance/page";
import RefundsPage from "@/app/admin/finance/refunds/page";
import ReportsPage from "@/app/admin/finance/reports/page";
import { POST as askCode } from "@/app/api/admin/finance/donations/[id]/code/route";
import { POST as refund } from "@/app/api/admin/finance/donations/[id]/refund/route";
import { GET as donationsFile } from "@/app/api/admin/finance/donations/csv/route";
import { GET as reportFile } from "@/app/api/admin/finance/reports/csv/route";
import { POST as login } from "@/app/api/admin/login/route";
import { POST as verify } from "@/app/api/auth/admin-2fa/verify/route";
import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/db/client";
import { readMonthGifts } from "@/lib/admin/dashboard";
import { giftsFrom, listGifts } from "@/lib/finance/donations";
import { ALL_TIME, monthRange } from "@/lib/finance/periods";
import { monthsOf, totalsIn, yearsOf } from "@/lib/finance/totals";
import { fakeStripe, type StripeCall } from "../give/fake-db";
import { clearGifts, gift, STRIPE } from "./finance-helpers";

const ORIGIN = "http://localhost:3000";
const OWNER_EMAIL = "owner@example.com";
const PASSWORD = `Quiet harbour ${randomBytes(6).toString("hex")}`;
let connection = 1;

const place = (response: Response) => {
  const url = new URL(response.headers.get("location") ?? "/none", ORIGIN);
  return url.pathname + url.search;
};
function post(path: string, fields: Record<string, string> = {}, origin = ORIGIN): NextRequest {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      origin,
      host: "localhost:3000",
      "content-type": "application/x-www-form-urlencoded",
      "x-forwarded-for": `198.51.100.${connection}`,
    },
    body: new URLSearchParams(fields).toString(),
  });
}
const get = (path: string) =>
  new NextRequest(`${ORIGIN}${path}`, { headers: { host: "localhost:3000" } });

async function signIn(name: string, password: string): Promise<void> {
  jar = createCookieJar();
  mail.length = 0;
  expect(place(await login(post("/api/admin/login", { email: name, password })))).toBe(
    "/admin/login?stage=code",
  );
  const code = /\b(\d{6})\b/.exec(mail.at(-1)!.textBody)![1]!;
  expect(place(await verify(post("/api/auth/admin-2fa/verify", { code })))).toBe(
    "/admin?welcome=1",
  );
  mail.length = 0;
}
async function signInAs(role: "ADMIN" | "SUPPORT", firstName = "Marcus"): Promise<string> {
  const email = `${firstName.toLowerCase()}-${randomBytes(4).toString("hex")}@example.com`;
  await prisma.adminUser.create({
    data: {
      firstName,
      lastName: "Bryan",
      email,
      role,
      passwordHash: await hashPassword(PASSWORD),
      acceptedAt: new Date(),
      createdBy: "super",
    },
  });
  await signIn(email, PASSWORD);
  return email;
}

/** Every call the pages make to Stripe, and nothing else on the network. */
function connect(handler: (call: StripeCall) => { status: number; body: unknown } | undefined) {
  vi.stubEnv("STRIPE_SECRET_KEY", STRIPE.secretKey);
  const stripe = fakeStripe(handler);
  vi.stubGlobal("fetch", (async (input: string | URL, init?: RequestInit) => {
    expect(new URL(String(input)).host).toBe("api.stripe.com");
    return stripe.fetchImpl(input, init);
  }) as typeof fetch);
  return stripe;
}
const empty = { status: 200, body: { data: [], has_more: false, available: [], pending: [] } };

type Query = Record<string, string>;
type Page = (props: never) => Promise<ReactElement>;
const props = (query: Query = {}, id = "") =>
  ({ params: Promise.resolve({ id }), searchParams: Promise.resolve(query) }) as never;

/** A page as its HTML and as its words. Every one of them is held to the same rules here. */
async function open(page: unknown, query: Query = {}, id = "") {
  const html = renderToStaticMarkup(await (page as Page)(props(query, id)));
  const text = html
    .replace(/<(style|script)[\s\S]*?<\/\1>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
  expect(html.match(/<h1[ >]/g)).toHaveLength(1);
  for (const table of html.match(/<table[\s\S]*?<\/table>/g) ?? []) {
    expect(table).toMatch(/<caption class="admin-sr">[^<]+<\/caption>/);
    for (const header of table.match(/<th[ >][^>]*>/g) ?? []) expect(header).toContain("scope=");
    // Each row is named by its first cell.
    expect(table.match(/<th scope="row"/g)?.length).toBe(table.match(/<tr>/g)!.length - 1);
  }
  for (const id of html.match(/aria-labelledby="([^"]+)"/g) ?? []) {
    expect(html).toContain(`id=${id.slice("aria-labelledby=".length)}`);
  }
  expect(text).not.toMatch(/undefined|\bnull\b|NaN|\[object|—|Invalid Date/);
  expect(text).not.toMatch(/\bgifts?\b/i);
  return { html, text };
}
const refusedPage = async (page: unknown, id = "") => {
  try {
    await (page as Page)(props({}, id));
    return null;
  } catch (error) {
    return String((error as { digest?: string }).digest);
  }
};

const PAGES = [
  ["the overview", FinancePage],
  ["donations", DonationsPage],
  ["refunds", RefundsPage],
  ["disputes", DisputesPage],
  ["deposits", DepositsPage],
  ["reports", ReportsPage],
  ["the audit log", AuditPage],
] as const;

beforeEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.stubEnv("ADMIN_EMAIL", OWNER_EMAIL);
  vi.stubEnv("ADMIN_USERNAME", "owner");
  vi.stubEnv("ADMIN_PASSWORD", PASSWORD);
  vi.stubEnv("STRIPE_SECRET_KEY", "");
  connection += 1;
  await clearGifts();
  await prisma.adminUser.deleteMany();
  await prisma.$executeRaw`DELETE FROM "AdminSession"`;
});
afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await clearGifts();
  await prisma.adminUser.deleteMany();
  await prisma.$disconnect();
});

describe("the sums", () => {
  it("are of what was received, by Eastern month and year", async () => {
    const at = (iso: string) => ({ createdAt: new Date(iso) });
    // The last half hour of 2025 in New York, already 2026 in UTC.
    await gift({ ...at("2026-01-01T04:30:00Z"), giftCents: 1000, totalCents: 1068, feeCents: 68 });
    await gift({ ...at("2026-01-01T05:00:00Z") });
    await gift({ ...at("2026-07-04T12:00:00Z"), stripeFeeCents: null });
    await gift({ ...at("2026-07-05T12:00:00Z"), refundedCents: 600 });
    await gift({
      ...at("2026-07-06T12:00:00Z"),
      disputed: true,
      disputeStatus: "lost",
      disputedCents: 2613,
    });
    await gift({
      ...at("2026-07-07T12:00:00Z"),
      disputed: true,
      disputeStatus: "won",
      disputedCents: 2613,
    });
    for (const status of ["failed", "canceled", "processing"]) {
      await gift({ ...at("2026-07-08T12:00:00Z"), status });
    }

    expect(await totalsIn(monthRange(2026, 7))).toEqual({
      gifts: 4,
      givenCents: 10000,
      feeCoveredCents: 452,
      chargedCents: 10452,
      stripeFeeCents: 318,
      feesUnknown: 1,
      refundedCents: 600,
      disputedCents: 2613,
      netCents: 10452 - 318 - 600 - 2613,
    });
    const now = new Date("2026-08-15T12:00:00Z");
    const months = await monthsOf(2026, now);
    expect(months.map((month) => month.totals.gifts)).toEqual([1, 0, 0, 0, 0, 0, 4, 0]);
    expect((await monthsOf(2025, now)).map((month) => month.totals.gifts)).toEqual([
      ...Array(11).fill(0),
      1,
    ]);
    const years = await yearsOf(now);
    expect(years.map((year) => [year.key, year.totals.gifts])).toEqual([
      ["2026", 5],
      ["2025", 1],
    ]);
    expect((await totalsIn(ALL_TIME)).gifts).toBe(6);
    // The Dashboard's month is the same month.
    expect(await readMonthGifts(new Date("2026-07-20T00:00:00Z"))).toMatchObject({
      gifts: 4,
      refundedCents: 600,
    });
  });
});

describe("when there is nothing yet", () => {
  it.each(PAGES)("%s reads well, whether or not Stripe answers", async (_, page) => {
    await signIn("owner", PASSWORD);
    const off = await open(page);
    connect(() => empty);
    const on = await open(page);
    vi.stubGlobal("fetch", async () => {
      throw new Error("down");
    });
    const silent = await open(page);
    for (const { text } of [off, on, silent]) expect(text).not.toMatch(/\b0 (donation|refund)/);
    expect(on.text).not.toMatch(/Stripe did not answer|not connected/);
  });

  it("says so in one plain sentence each", async () => {
    await signIn("owner", PASSWORD);
    connect(() => empty);
    const said = async (page: unknown, query?: Query) => (await open(page, query)).text;
    const overview = await said(FinancePage);
    expect(overview).toContain(
      "Donations are deposited to Averentium LLC’s business bank account for now.",
    );
    expect(overview).toContain("No donation has been received yet.");
    expect(overview).toContain("None yet Nothing is waiting to be deposited");
    expect(overview).not.toContain("$0.00 $0.00");
    expect(await said(ReportsPage)).toContain(
      "No donation has been received yet, so there is nothing to report.",
    );
    expect(await said(DonationsPage)).toContain("There are no donations yet.");
    expect(await said(DonationsPage, { q: "Emma" })).toContain("No donation matches.");
    expect(await said(RefundsPage)).toContain("Nothing has been refunded.");
    expect(await said(DisputesPage)).toContain("No donation has been disputed.");
    expect(await said(DepositsPage)).toContain("There are no deposits yet.");
    vi.stubGlobal("fetch", async () => {
      throw new Error("down");
    });
    for (const page of [FinancePage, DisputesPage, DepositsPage]) {
      expect(await said(page)).toContain("Stripe did not answer. Reload the page in a minute.");
    }
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    expect(await said(DepositsPage)).toContain("Stripe is not connected");
  });
});

describe("the donations", () => {
  const charge = (id: string, intent: string, name: string) => ({
    id,
    payment_intent: intent,
    billing_details: { name },
    receipt_number: "1234-5678",
    payment_method_details: { card: { brand: "visa", last4: "4242" } },
    outcome: { risk_level: "elevated" },
  });

  it("are listed with their donors, and found by name, address, status and date", async () => {
    await signIn("owner", PASSWORD);
    const emma = await gift({
      createdAt: new Date("2026-12-03T17:00:00Z"),
      ...(giftsFrom("emma@example.com") as { emailHash: string }),
    });
    const marcus = await gift({
      createdAt: new Date("2026-12-01T17:00:00Z"),
      riskFlag: true,
      refundedCents: 500,
    });
    const failed = await gift({ status: "failed", stripeChargeId: null });
    const charges = [
      charge(emma.stripeChargeId!, emma.stripePaymentIntentId!, "Emma Dawson"),
      charge(marcus.stripeChargeId!, marcus.stripePaymentIntentId!, "Marcus Bryan"),
    ];
    const stripe = connect((call) =>
      call.path === "/v1/charges"
        ? { status: 200, body: { data: charges, has_more: false } }
        : { status: 200, body: charges.find((one) => call.path.endsWith(one.id)) },
    );

    const all = await open(DonationsPage);
    expect(all.text).toContain("3 donations, newest first.");
    expect(all.text).toMatch(/Emma Dawson Received \$25\.00 \$1\.13 \$1\.06 \$25\.07 Card, Visa/);
    expect(all.text).toContain("Received $5.00 refunded, flagged as risky");
    expect(all.html).toContain(`href="/admin/finance/donations/${failed.id}"`);

    const ids = async (query: Query) =>
      [...(await open(DonationsPage, query)).html.matchAll(/donations\/([0-9a-f-]{36})"/g)].map(
        (match) => match[1],
      );
    expect(await ids({ q: "bryan" })).toEqual([marcus.id]);
    expect(await ids({ q: "emma@example.com" })).toEqual([emma.id]);
    expect(await ids({ q: marcus.stripePaymentIntentId! })).toEqual([marcus.id]);
    expect(await ids({ status: "flagged" })).toEqual([marcus.id]);
    expect(await ids({ status: "failed" })).toEqual([failed.id]);
    expect(await ids({ from: "2026-12-02", to: "2026-12-03" })).toEqual([emma.id]);
    expect(await ids({ q: "bryan", from: "2026-12-02" })).toEqual([]);
    // Each search read Stripe once, and no donor twice.
    stripe.calls.length = 0;
    await ids({ q: "bryan" });
    expect(stripe.calls.map((call) => call.path)).toEqual(["/v1/charges"]);
  });

  it("come twenty-five to a page", async () => {
    await signIn("owner", PASSWORD);
    for (let day = 1; day <= 27; day += 1) {
      await gift({ createdAt: new Date(Date.UTC(2026, 10, day, 12)), stripeChargeId: null });
    }
    const first = await open(DonationsPage);
    expect(first.text).toContain("Page 1 of 2 Older donations");
    expect(first.text).not.toContain("Newer donations");
    const second = await open(DonationsPage, { page: "2" });
    expect(second.text).toContain("Newer donations Page 2 of 2");
    expect(second.html.match(/scope="row"/g)).toHaveLength(2);
    expect((await listGifts({}, 9)).pages.page).toBe(2);
  });

  it("each say all that is known of them", async () => {
    await signIn("owner", PASSWORD);
    const given = await gift({
      createdAt: new Date("2026-12-03T17:00:00Z"),
      receiptRequested: true,
      disputed: true,
      disputeStatus: "needs_response",
      disputedCents: 2613,
    });
    connect((call) => {
      if (call.path === "/v1/disputes") {
        const dispute = {
          id: "dp_1",
          payment_intent: given.stripePaymentIntentId,
          amount: 2613,
          status: "needs_response",
          reason: "fraudulent",
          evidence_details: { due_by: Date.parse("2026-12-20T04:59:59Z") / 1000 },
        };
        return { status: 200, body: { data: [dispute] } };
      }
      return {
        status: 200,
        body: {
          ...charge(given.stripeChargeId!, given.stripePaymentIntentId!, "Emma Dawson"),
          receipt_email: "emma@example.com",
          receipt_url: "https://pay.stripe.com/receipts/1",
        },
      };
    });
    const { text, html } = await open(DonationPage, {}, given.id);
    for (const words of [
      "Donation of $25.00",
      "Name Emma Dawson",
      "Card, Visa ending 4242",
      "Held in a dispute $26.13",
      "Needs an answer",
      "Answer by Dec 19, 11:59 PM Eastern",
      "at emma@example.com. Stripe sends it. Its number is 1234-5678.",
      "Stripe’s own risk level: elevated.",
      "so it cannot be refunded here",
    ]) {
      expect(text).toContain(words);
    }
    expect(html).toContain(
      `https://dashboard.stripe.com/acct_1Ugx0bGwJl4vCVuJ/test/payments/${given.stripePaymentIntentId}`,
    );
    const disputes = await open(DisputesPage);
    expect(disputes.text).toMatch(/Needs an answer .* Dec 19, 11:59 PM Answer in Stripe \$26\.13/);
    // Without Stripe the site's own record is shown, and says what is missing.
    vi.stubGlobal("fetch", async () => {
      throw new Error("down");
    });
    expect((await open(DisputesPage)).text).toMatch(/without the deadlines\. .* Needs an answer/);
    expect((await open(DonationPage, {}, given.id)).text).toContain(
      "Stripe did not answer. Reload the page in a minute. What only Stripe knows is missing below.",
    );
    expect(await refusedPage(DonationPage, "nothing-like-it")).toContain("404");
  });
});

describe("deposits", () => {
  it("say when, how much, which account, and what is in them", async () => {
    await signIn("owner", PASSWORD);
    const given = await gift();
    const payout = {
      id: "po_1",
      amount: 2507,
      status: "in_transit",
      arrival_date: Date.parse("2026-12-05T00:00:00Z") / 1000,
      created: Date.parse("2026-12-03T10:00:00Z") / 1000,
      automatic: true,
      destination: { bank_name: "FIRST BANK", last4: "6789" },
    };
    connect((call) => {
      if (call.path === "/v1/payouts") {
        return { status: 200, body: { data: [payout], has_more: true } };
      }
      if (call.path === "/v1/payouts/po_1") return { status: 200, body: payout };
      if (call.path === "/v1/payouts/po_2") {
        return { status: 200, body: { ...payout, id: "po_2", automatic: false } };
      }
      if (call.path === "/v1/balance_transactions") {
        const line = {
          id: "txn_1",
          type: "charge",
          reporting_category: "charge",
          amount: 2613,
          fee: 106,
          net: 2507,
          source: given.stripeChargeId,
        };
        return { status: 200, body: { data: [line], has_more: false } };
      }
      return undefined;
    });
    const list = await open(DepositsPage);
    expect(list.text).toMatch(/Dec 5 \$25\.07 On its way to the bank FIRST BANK, ending 6789/);
    expect(list.html).toContain('href="/admin/finance/deposits?after=po_1"');
    const one = await open(DepositPage, {}, "po_1");
    expect(one.text).toContain("Deposit of $25.07");
    expect(one.text).toMatch(/Donation \$26\.13 \$1\.06 \$25\.07/);
    expect(one.html).toContain(`href="/admin/finance/donations/${given.id}"`);
    expect((await open(DepositPage, {}, "po_2")).text).toContain("started this deposit by hand");
    expect(await refusedPage(DepositPage, "po_3")).toContain("404");
    expect(await refusedPage(DepositPage, "../secrets")).toContain("404");
  });
});

describe("a refund from its button", () => {
  const params = (id: string) => ({ params: Promise.resolve({ id }) });
  const press = (id: string, fields: Query) =>
    refund(post(`/api/admin/finance/donations/${id}/refund`, fields), params(id));

  it("emails a code to the admin's own address, refunds, and says how it went", async () => {
    const email = await signInAs("ADMIN");
    const given = await gift();
    const stripe = connect((call) =>
      call.method === "POST"
        ? { status: 200, body: { id: "re_1", status: "succeeded" } }
        : { status: 200, body: {} },
    );
    const page = await open(DonationPage, {}, given.id);
    expect(page.text).toContain("$26.13 can still be refunded.");
    expect(page.html).toContain(
      `<form method="post" action="/api/admin/finance/donations/${given.id}/code"`,
    );

    const asked = await askCode(
      post(`/api/admin/finance/donations/${given.id}/code`),
      params(given.id),
    );
    expect(place(asked)).toBe(`/admin/finance/donations/${given.id}?done=code_sent`);
    expect(mail.map((message) => message.to)).toEqual([email]);
    const code = /\b(\d{6})\b/.exec(mail[0]!.textBody)![1]!;
    const after = await open(DonationPage, { done: "code_sent" }, given.id);
    // Said once, inside step 2, one move before its fields.
    expect(after.text).toMatch(
      /Step 2: confirm the refund A 6-digit code is on its way to your email\. Enter it below to confirm the refund\. Why is it being refunded\?/,
    );
    expect(after.html.match(/on its way to your email/g)).toHaveLength(1);

    // What is missing is said, and what was typed stays.
    const form = { reason: "duplicate", amount: "part", dollars: "5", confirm: "1", code };
    expect(place(await press(given.id, { ...form, reason: "" }))).toBe(
      `/admin/finance/donations/${given.id}?problem=reason&amount=part&dollars=5`,
    );
    const wrong = place(await press(given.id, { ...form, dollars: "five" }));
    expect(wrong).toBe(
      `/admin/finance/donations/${given.id}?problem=amount&reason=duplicate&amount=part&dollars=five`,
    );
    const back = await open(
      DonationPage,
      { problem: "amount", reason: "duplicate", amount: "part", dollars: "50.00" },
      given.id,
    );
    expect(back.html).toMatch(
      /id="refund-dollars"[^>]*aria-invalid="true" aria-describedby="refund-message"[^>]*value="50.00"/,
    );
    expect(back.html).toMatch(/name="reason" (required="" )?checked="" value="duplicate"/);
    expect(place(await press(given.id, { ...form, confirm: "" }))).toContain("problem=confirm");
    expect(place(await press(given.id, { ...form, code: "" }))).toContain("problem=code");
    expect(stripe.calls.filter((call) => call.method === "POST")).toHaveLength(0);

    expect(place(await press(given.id, form))).toBe(
      `/admin/finance/donations/${given.id}?done=refunded`,
    );
    const refunded = await open(DonationPage, { done: "refunded" }, given.id);
    expect(refunded.text).toContain(
      "Received Stripe accepted the refund. It returns the money to the donor’s card.",
    );
    expect(refunded.text).toContain(
      "Refund of $5.00: Refunded. Reason: Made twice. Asked for by Marcus Bryan.",
    );
    expect(refunded.text).toContain("$21.13 can still be refunded.");
    expect(refunded.text).toContain("Refund of $5.00 re_1");
    const list = await open(RefundsPage);
    expect(list.text).toMatch(/\$5\.00 \$26\.13 Made twice Refunded Marcus Bryan/);
    const audit = await open(AuditPage, { action: "refund.done" });
    expect(audit.text).toMatch(
      /Marcus Bryan Refund accepted by Stripe \$5\.00 Made twice \$25\.00, \w{3} \d/,
    );
    // The site's general audit trail has it too, with where it was asked from.
    expect(
      await prisma.adminAuditLog.count({
        where: { action: "finance.refund", entityId: given.id, actorUsername: email },
      }),
    ).toBeGreaterThan(0);
  });

  it("with no answer from Stripe says that, and offers to check again", async () => {
    await signIn("owner", PASSWORD);
    const given = await gift({ stripeChargeId: null });
    let down = true;
    const stripe = connect((call) => {
      if (call.method === "GET") return { status: 200, body: { data: [] } };
      if (down) return { status: 500, body: {} };
      return { status: 200, body: { id: "re_2", status: "succeeded" } };
    });
    await askCode(post(`/api/admin/finance/donations/${given.id}/code`), params(given.id));
    const code = /\b(\d{6})\b/.exec(mail[0]!.textBody)![1]!;
    const form = { reason: "fraudulent", amount: "full", confirm: "1", code };
    expect(place(await press(given.id, form))).toBe(
      `/admin/finance/donations/${given.id}?problem=unknown`,
    );
    const page = await open(DonationPage, { problem: "unknown" }, given.id);
    // Beside the button to press next, not at the top of the page.
    expect(page.text).toMatch(
      /A refund is waiting for Stripe’s answer Stripe has not said yet whether the refund went through\. .* below\. A refund of \$26\.13/,
    );
    expect(page.html).not.toContain("Email me a code");
    const list = await open(RefundsPage);
    expect(list.text).toContain("Waiting for Stripe’s answer $26.13");
    // The link leads to the waiting refund itself, not to the top of its donation.
    expect(list.html).toContain(`href="/admin/finance/donations/${given.id}#refund"`);
    expect(page.html).toContain('<h2 id="refund" tabindex="-1">');
    expect((await open(FinancePage)).text).toContain(
      "Needs you 1 refund waiting for Stripe’s answer",
    );
    // No second refund can be started meanwhile.
    expect(
      place(await askCode(post(`/api/admin/finance/donations/${given.id}/code`), params(given.id))),
    ).toContain("problem=unknown");

    down = false;
    expect(place(await press(given.id, { intent: "check" }))).toBe(
      `/admin/finance/donations/${given.id}?done=refunded`,
    );
    // The same address opened again later does not still say so.
    expect((await open(DonationPage, { problem: "unknown" }, given.id)).text).not.toContain(
      "has not said yet",
    );
    const keys = stripe.calls
      .filter((call) => call.method === "POST")
      .map((call) => call.headers["idempotency-key"]);
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
    expect(place(await press(given.id, { intent: "check" }))).toContain("done=none_waiting");
  });
});

describe("the files", () => {
  it("hold what the page lists, with no donor in them, and each is written down", async () => {
    await signInAs("ADMIN");
    const emma = await gift({ createdAt: new Date("2026-12-03T17:05:00Z"), refundedCents: 100 });
    await gift({ createdAt: new Date("2025-12-03T17:05:00Z"), status: "failed" });
    connect(() => ({
      status: 200,
      body: {
        data: [
          {
            id: emma.stripeChargeId,
            payment_intent: emma.stripePaymentIntentId,
            billing_details: { name: "Emma Dawson" },
          },
        ],
      },
    }));
    const file = await donationsFile(
      get("/api/admin/finance/donations/csv?from=2026-01-01&q=emma"),
    );
    expect(file.headers.get("content-disposition")).toBe(
      'attachment; filename="via-fidei-donations-from-2026-01-01.csv"',
    );
    const [header, ...lines] = (await file.text()).trim().split("\r\n");
    expect(header).toContain("Date (Eastern),Status,Given,Card fee covered,Charged,Stripe fee");
    expect(lines).toEqual([
      `2026-12-03 12:05,Received,25.00,1.13,26.13,1.06,1.00,0.00,24.07,Card,Visa,No,,${emma.id},${emma.stripePaymentIntentId},${emma.stripeChargeId}`,
    ]);

    const year = await reportFile(get("/api/admin/finance/reports/csv?year=2026"));
    const months = (await year.text()).trim().split("\r\n");
    expect(months).toContain("December 2026,1,25.00,1.13,26.13,1.06,0,1.00,0.00,24.07");
    const years = await (await reportFile(get("/api/admin/finance/reports/csv"))).text();
    expect(years).toContain("\r\n2026,1,25.00,");
    expect(place(await reportFile(get("/api/admin/finance/reports/csv?year=1890")))).toBe(
      "/admin/finance/reports",
    );

    const written = await prisma.financeAuditEvent.findMany({
      where: { action: { startsWith: "export." } },
      orderBy: { createdAt: "desc" },
      take: 3,
    });
    expect(written.map((event) => (event.detail as { file: string }).file).sort()).toEqual([
      "via-fidei-2026-by-month.csv",
      "via-fidei-by-year.csv",
      "via-fidei-donations-from-2026-01-01.csv",
    ]);
    expect(JSON.stringify(written)).not.toMatch(/emma/i);
    expect((await open(AuditPage)).text).toContain("Donations downloaded");
  });

  it("are not half made: a search Stripe did not answer goes back to the page", async () => {
    await signIn("owner", PASSWORD);
    vi.stubEnv("STRIPE_SECRET_KEY", STRIPE.secretKey);
    vi.stubGlobal("fetch", async () => {
      throw new Error("down");
    });
    const answer = await donationsFile(get("/api/admin/finance/donations/csv?q=emma"));
    expect(place(answer)).toBe("/admin/finance/donations?q=emma");
  });
});

describe("who may see money", () => {
  const params = (id: string) => ({ params: Promise.resolve({ id }) });

  it("a Support Admin sees none of it and can do none of it", async () => {
    const given = await gift();
    await signInAs("SUPPORT");
    for (const [, page] of PAGES) {
      expect(await refusedPage(page)).toContain("/admin/forbidden?need=finance.read");
    }
    expect(await refusedPage(DonationPage, given.id)).toContain("/admin/forbidden");
    expect(await refusedPage(DepositPage, "po_1")).toContain("/admin/forbidden");
    const answers = await Promise.all([
      askCode(post(`/api/admin/finance/donations/${given.id}/code`), params(given.id)),
      refund(post(`/api/admin/finance/donations/${given.id}/refund`), params(given.id)),
      donationsFile(get("/api/admin/finance/donations/csv")),
      reportFile(get("/api/admin/finance/reports/csv")),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([403, 403, 403, 403]);
    expect(mail).toHaveLength(0);
    expect(await prisma.donationRefund.count()).toBe(0);
  });

  it("nobody signed out does either, nor another site in an admin's name", async () => {
    const given = await gift();
    for (const [, page] of PAGES) expect(await refusedPage(page)).toContain("/admin/login");
    expect(place(await donationsFile(get("/api/admin/finance/donations/csv")))).toBe(
      "/admin/login",
    );
    const path = `/api/admin/finance/donations/${given.id}/code`;
    expect(place(await askCode(post(path), params(given.id)))).toBe("/admin/login");
    await signIn("owner", PASSWORD);
    const forged = await askCode(post(path, {}, "https://example.org"), params(given.id));
    expect(forged.status).toBe(403);
    expect(mail).toHaveLength(0);
  });
});
