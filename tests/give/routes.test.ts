import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { fakeGiveDb } from "./fake-db";

// The routes' doors: what a refusal answers, and that the console's routes need the
// signature (and are not there at all until the secret is set).

const db = fakeGiveDb();
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
const startGift = vi.fn();
vi.mock("@/lib/give/intent", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/give/intent")>()),
  startGift: (...args: unknown[]) => startGift(...args),
}));

const { POST: intent } = await import("@/app/api/give/intent/route");
const { POST: confirm } = await import("@/app/api/give/confirm/route");
const { GET: list } = await import("@/app/api/averentium/donations/route");
const { POST: refund } = await import("@/app/api/averentium/donations/[id]/refund/route");
const { consoleSignature } = await import("@/lib/give/console-auth");
const { issueGiveFormToken, giveFormProof } = await import("@/lib/give/form-guard");

const ORIGIN = "http://localhost:3000";
const KEY = Buffer.alloc(32, 5);

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(
    new Request(`${ORIGIN}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

describe("POST /api/give/intent", () => {
  beforeEach(() => startGift.mockReset());

  it("refuses a post from another site", async () => {
    const res = await intent(post("/api/give/intent", {}, { origin: "https://evil.example" }));
    expect(res.status).toBe(400);
    expect((await res.json()).outcome).toBe("retry");
  });

  it("refuses an unexpected field, with a fresh form note and nothing echoed", async () => {
    const res = await intent(
      post("/api/give/intent", {
        giftCents: 1000,
        coverFee: true,
        paymentMethod: "pm_abcdefgh12",
        amount: 5,
      }),
    );
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body).toMatchObject({ ok: false, outcome: "invalid" });
    expect(typeof body.formToken).toBe("string");
    expect(startGift).not.toHaveBeenCalled();
  });

  it("refuses a gift below US$1 or above US$10,000", async () => {
    for (const giftCents of [99, 1_000_001]) {
      const res = await intent(
        post("/api/give/intent", { giftCents, coverFee: true, paymentMethod: "pm_abcdefgh12" }),
      );
      expect((await res.json()).outcome).toBe("invalid");
    }
  });

  it("refuses a post without the page's note, its script's proof, or with the trap filled", async () => {
    const token = issueGiveFormToken(Date.now() - 10_000);
    const base = { giftCents: 1000, coverFee: true, paymentMethod: "pm_abcdefgh12" };
    for (const extra of [
      {},
      { formToken: token },
      { formToken: token, formProof: giveFormProof(token), website: "x" },
    ]) {
      const res = await intent(post("/api/give/intent", { ...base, ...extra }));
      expect((await res.json()).outcome).toBe("retry");
    }
    expect(startGift).not.toHaveBeenCalled();
  });

  it("passes a good post on and answers only the outcome", async () => {
    startGift.mockResolvedValue({ outcome: "declined", donationId: "d", reason: "bank_declined" });
    const token = issueGiveFormToken(Date.now() - 10_000);
    const res = await intent(
      post("/api/give/intent", {
        giftCents: 1000,
        coverFee: true,
        paymentMethod: "pm_abcdefgh12",
        formToken: token,
        formProof: giveFormProof(token),
        website: "",
      }),
    );
    const body = await res.json();
    expect(res.status).toBe(402);
    expect(body.outcome).toBe("declined");
    expect(JSON.stringify(body)).not.toContain("bank_declined");
    expect(startGift.mock.calls[0]![0]).toMatchObject({
      giftCents: 1000,
      coverFee: true,
      email: null,
      paymentMethodId: "pm_abcdefgh12",
      locale: "en",
    });
  });
});

describe("a gift that comes too soon after others", () => {
  const good = () => {
    const token = issueGiveFormToken(Date.now() - 10_000);
    return post("/api/give/intent", {
      giftCents: 1000,
      coverFee: true,
      paymentMethod: "pm_abcdefgh12",
      formToken: token,
      formProof: giveFormProof(token),
      website: "",
    });
  };

  it("is told when to come back, the same whichever limit it met", async () => {
    startGift.mockReset();
    for (const reason of ["source_hour", "source_day", "small_burst"]) {
      startGift.mockResolvedValueOnce({ outcome: "rate", reason });
      const res = await intent(good());
      expect(res.status).toBe(429);
      expect(res.headers.get("retry-after")).toBe("3600");
      expect(JSON.stringify(await res.json())).not.toContain(reason);
    }
    startGift.mockResolvedValueOnce({ outcome: "declined" });
    expect((await intent(good())).headers.get("retry-after")).toBeNull();
  });

  it("is told so too when a bank's check is confirmed over and over", async () => {
    let res = await confirm(post("/api/give/confirm", { donationId: "none" }));
    for (let i = 0; i < 25 && res.status !== 429; i += 1) {
      res = await confirm(post("/api/give/confirm", { donationId: "none" }));
    }
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(Number(res.headers.get("retry-after"))).toBeLessThanOrEqual(60);
  });
});

describe("the console's routes", () => {
  afterEach(() => {
    delete process.env.VIAFIDEI_CONSOLE_SECRET;
  });

  function signed(id: string, content: string) {
    const ts = String(Math.floor(Date.now() / 1000));
    return {
      "webhook-id": id,
      "webhook-timestamp": ts,
      "webhook-signature": `v1,${consoleSignature(KEY, id, ts, content)}`,
    };
  }

  it("are not there until the secret is set, and refuse an unsigned call once it is", async () => {
    const unsigned = new NextRequest(new Request(`${ORIGIN}/api/averentium/donations`));
    expect((await list(unsigned)).status).toBe(404);
    process.env.VIAFIDEI_CONSOLE_SECRET = `whsec_${KEY.toString("base64")}`;
    expect((await list(unsigned)).status).toBe(401);
  });

  it("lists gifts for a signed call", async () => {
    process.env.VIAFIDEI_CONSOLE_SECRET = `whsec_${KEY.toString("base64")}`;
    const target = "/api/averentium/donations?limit=10";
    const res = await list(
      new NextRequest(new Request(`${ORIGIN}${target}`, { headers: signed("list-1", target) })),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      v: 1,
      donations: [],
      nextCursor: null,
      totals: { attempts: 0 },
    });
  });

  it("refuses a refund whose body names another gift than its path", async () => {
    process.env.VIAFIDEI_CONSOLE_SECRET = `whsec_${KEY.toString("base64")}`;
    const body = JSON.stringify({
      v: 1,
      donationId: "other",
      requestKey: "refund-0001",
      reason: "duplicate",
    });
    const res = await refund(
      post("/api/averentium/donations/g1/refund", body, signed("rf-1", body)),
      {
        params: Promise.resolve({ id: "g1" }),
      },
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid", field: "donationId" });
  });
});
