/**
 * A member's calendar choice (Church and country) is kept in CalendarPreference so it
 * follows them to every browser and app; only explicit choices are stored.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  prisma: {
    calendarPreference: { findUnique: vi.fn(), upsert: vi.fn() },
  },
}));
vi.mock("@/lib/db/client", () => db);

import { calendarChoiceFor, saveCalendarChoice } from "@/lib/calendar/preference";

beforeEach(() => {
  vi.clearAllMocks();
  db.prisma.calendarPreference.upsert.mockResolvedValue({});
});

describe("CalendarPreference", () => {
  it("reads a saved choice, old spellings included, and nothing when never chosen", async () => {
    db.prisma.calendarPreference.findUnique.mockResolvedValueOnce({
      church: "syroMalabar",
      country: "IN",
    });
    expect(await calendarChoiceFor("u1")).toEqual({ church: "syro-malabar", country: "IN" });
    db.prisma.calendarPreference.findUnique.mockResolvedValueOnce(null);
    expect(await calendarChoiceFor("u1")).toBeNull();
    db.prisma.calendarPreference.findUnique.mockResolvedValueOnce({
      church: "ukrainian",
      country: "ZZ",
    });
    expect(await calendarChoiceFor("u1")).toEqual({ church: "ukrainian", country: null });
  });

  it("saves only what was chosen; a country of null is automatic", async () => {
    await saveCalendarChoice("u1", { church: "ukrainian" });
    expect(db.prisma.calendarPreference.upsert).toHaveBeenLastCalledWith({
      where: { userId: "u1" },
      create: { userId: "u1", church: "ukrainian", country: null },
      update: { church: "ukrainian" },
    });
    await saveCalendarChoice("u1", { country: "UA" });
    expect(db.prisma.calendarPreference.upsert).toHaveBeenLastCalledWith({
      where: { userId: "u1" },
      create: { userId: "u1", church: null, country: "UA" },
      update: { country: "UA" },
    });
    await saveCalendarChoice("u1", { country: null });
    expect(db.prisma.calendarPreference.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ update: { country: null } }),
    );
  });

  it("saves nothing for a value that is not a Church", async () => {
    await saveCalendarChoice("u1", { church: "klingon" });
    expect(db.prisma.calendarPreference.upsert).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/profile: the calendar", () => {
  const auth = { requireUser: vi.fn() };
  const update = vi.fn();
  const save = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.doMock("@/lib/auth", () => auth);
    vi.doMock("@/lib/security/rate-limit", () => ({
      RATE_POLICIES: { profileWrite: { windowMs: 60_000, max: 30 } },
      rateLimit: vi.fn(async () => ({ ok: true, remaining: 10, resetAt: Date.now() + 60_000 })),
    }));
    vi.doMock("@/lib/data/profile", () => ({
      getProfileForUser: vi.fn(async () => ({ userId: "u1" })),
      updateProfile: update,
    }));
    vi.doMock("@/lib/calendar/preference", () => ({ saveCalendarChoice: save }));
    vi.doMock("@/lib/audit", () => ({ writeAudit: vi.fn() }));
    vi.doMock("next/headers", () => ({ cookies: async () => ({ set: vi.fn(), delete: vi.fn() }) }));
    auth.requireUser.mockResolvedValue({ id: "u1", email: "member@example.test" });
    update.mockResolvedValue({ ok: true, profile: {} });
    save.mockResolvedValue(undefined);
  });

  const patch = async (body: unknown) => {
    const { PATCH } = await import("@/app/api/profile/route");
    return PATCH(
      new NextRequest(
        new Request("http://localhost/api/profile", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      ),
    );
  };

  it("keeps a Church and a country in the account, leaving the profile alone", async () => {
    expect((await patch({ church: "syroMalankara" })).status).toBe(200);
    expect(save).toHaveBeenLastCalledWith("u1", { church: "syro-malankara" });
    expect((await patch({ calendarCountry: "ua" })).status).toBe(200);
    expect(save).toHaveBeenLastCalledWith("u1", { country: "UA" });
    expect((await patch({ calendarCountry: null })).status).toBe(200);
    expect(save).toHaveBeenLastCalledWith("u1", { country: null });
    expect(update).not.toHaveBeenCalled();
  });

  it("refuses a Church that is not one, never saving it as the Latin Church", async () => {
    expect((await patch({ church: "anglican" })).status).toBe(400);
    expect((await patch({ church: "__proto__" })).status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  it("refuses a country that is not one", async () => {
    expect((await patch({ calendarCountry: "XX" })).status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  it("is for members only", async () => {
    auth.requireUser.mockResolvedValueOnce(null);
    expect((await patch({ church: "maronite" })).status).toBe(401);
    expect(save).not.toHaveBeenCalled();
  });
});
