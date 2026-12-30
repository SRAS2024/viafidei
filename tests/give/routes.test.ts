import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { fakeGiveDb } from "./fake-db";

// The routes' doors: what a refusal answers.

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
const { issueGiveFormToken, giveFormProof } = await import("@/lib/give/form-guard");

const ORIGIN = "http://localhost:3000";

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
