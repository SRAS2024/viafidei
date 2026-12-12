import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimit(...args) };
});

const authenticateAccessToken = vi.fn();
vi.mock("@/lib/auth/app-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/app-session")>();
  return { ...actual, authenticateAccessToken: (...a: unknown[]) => authenticateAccessToken(...a) };
});

const acceptanceFindMany = vi.fn();
const acceptanceCreate = vi.fn();
const versionFindMany = vi.fn();
vi.mock("@/lib/db/client", () => ({
  prisma: {
    agreementAcceptance: {
      findMany: (...a: unknown[]) => acceptanceFindMany(...a),
      create: (...a: unknown[]) => acceptanceCreate(...a),
    },
    agreementVersion: {
      findUnique: async () => null,
      findMany: (...a: unknown[]) => versionFindMany(...a),
      create: async (args: { data: { sha256: string } }) => ({ sha256: args.data.sha256 }),
    },
  },
}));

const saveContent = vi.fn();
vi.mock("@/lib/data/saved", () => ({
  saveContent: (...a: unknown[]) => saveContent(...a),
  unsaveContent: vi.fn(),
}));

const loadReadingsView = vi.fn();
vi.mock("@/app/liturgy/readings/load-readings", () => ({
  loadReadingsView: (...a: unknown[]) => loadReadingsView(...a),
}));

import { NextRequest } from "next/server";

import { POST as acceptPost } from "@/app/api/v1/agreement/accept/route";
import { GET as agreementGet } from "@/app/api/v1/agreement/route";
import { PUT as favoritePut } from "@/app/api/v1/me/favorites/[type]/[slug]/route";
import { GET as meGet } from "@/app/api/v1/me/route";
import { GET as weekGet } from "@/app/api/v1/readings/week/route";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { resetAgreementStoreForTests } from "@/lib/legal/acceptance";
import { AGREEMENT_VERSION, agreementTextFor, englishAgreement } from "@/lib/legal/agreement";

const req = (
  url: string,
  init: { headers?: Record<string, string>; body?: unknown; method?: string } = {},
) =>
  new NextRequest(
    new Request(`http://localhost${url}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...init.headers,
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    }),
  );
const BEARER = { authorization: "Bearer vfa_test" };
const USER = {
  id: "u1",
  email: "emma@example.com",
  emailVerifiedAt: null,
  firstName: "Emma",
  lastName: "Dawson",
  language: "en",
  createdAt: new Date("2026-11-01"),
};
const SESSION = { id: "s1", platform: "ios", userId: "u1" };
const VIEW = (date: string, hasText: boolean) => ({
  date,
  title: `Readings for ${date}`,
  sections: [
    { kind: "first", label: "Reading 1", citation: "Dn 7:15-27", body: hasText ? "Text" : null },
  ],
  masses: [],
  formularies: [],
  href: `/liturgy/readings?date=${date}`,
  eveningHref: null,
  hasText,
});

beforeEach(() => {
  vi.clearAllMocks();
  resetAgreementStoreForTests();
  rateLimit.mockResolvedValue({ ok: true, remaining: 599, resetAt: Date.now() + 60_000 });
  authenticateAccessToken.mockResolvedValue({ user: USER, session: SESSION });
  acceptanceFindMany.mockResolvedValue([]);
  versionFindMany.mockResolvedValue([]);
  acceptanceCreate.mockImplementation(async () => ({ id: "a1", acceptedAt: new Date() }));
  loadReadingsView.mockImplementation(async (date: Date) =>
    VIEW(date.toISOString().slice(0, 10), true),
  );
});

describe("GET /api/v1/agreement", () => {
  it("answers the current version, its hash, the text, the outline and the screen's words", async () => {
    const res = await agreementGet(req("/api/v1/agreement?locale=en"));
    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toMatch(/^"/);
    expect(res.headers.get("cache-control")).toContain("public");
    const body = await res.json();
    expect(body).toMatchObject({
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      locale: "en",
      translated: false,
      shownSha256: englishAgreement().sha256,
      title: "Via Fidei Agreement",
      url: "https://etviafidei.com/agreement",
    });
    expect(body.body).toBe(englishAgreement().body);
    expect(body.sections.map((p: { id: string }) => p.id)).toEqual([
      "terms-of-use",
      "privacy-policy",
      "giving",
    ]);
    expect(body.screen.submit).toBe("Agree and continue");
  });

  it("shows the reader's own translation, naming the English text an acceptance agrees to", async () => {
    const body = await (await agreementGet(req("/api/v1/agreement?locale=es"))).json();
    expect(body.locale).toBe("es");
    expect(body.requestedLocale).toBe("es");
    expect(body.translated).toBe(true);
    expect(body.sha256).toBe(englishAgreement().sha256);
    expect(body.shownSha256).toBe(agreementTextFor("es")!.sha256);
    expect(body.body).toBe(agreementTextFor("es")!.body);
    expect(body.title).toBe("Acuerdo de Via Fidei");
    expect(body.screen.submit).toBe("Aceptar y continuar");
    expect(body.screen.englishShown).toBeNull();
    expect(body.sections.map((p: { id: string }) => p.id)).toEqual([
      "terms-of-use",
      "privacy-policy",
      "giving",
    ]);
    expect(body.sections[0].sections[20]).toMatchObject({ id: "section-21", number: 21 });
  });

  it("can leave the text out, refuses an unknown locale, and answers 304 to its ETag", async () => {
    const lean = await (await agreementGet(req("/api/v1/agreement?body=none"))).json();
    expect(lean.body).toBeUndefined();
    expect((await agreementGet(req("/api/v1/agreement?locale=xx"))).status).toBe(400);
    const first = await agreementGet(req("/api/v1/agreement"));
    const again = await agreementGet(
      req("/api/v1/agreement", { headers: { "if-none-match": first.headers.get("etag")! } }),
    );
    expect(again.status).toBe(304);
  });
});

// The apps never mention giving (owner, 2026-12-04): asked by an app, the screen's key points
// leave out the one about gifts, and the outline marks Part 3 as applying only on the website,
// where the apps fold it closed. The Agreement's words and hashes are the same for both.
describe("GET /api/v1/agreement from the apps", () => {
  const IOS = { "x-client": "viafidei-ios/12" };
  const ANDROID = { "x-client": "viafidei-android/3" };
  const giftsPoint = (locale: "en" | "es") => DICTIONARIES[locale]!["agreement.point.gifts"]!;

  it("leaves the point about gifts out of the screen's key points, and only that one", async () => {
    const web = await (await agreementGet(req("/api/v1/agreement?locale=en"))).json();
    const app = await (
      await agreementGet(req("/api/v1/agreement?locale=en", { headers: IOS }))
    ).json();
    expect(web.screen.keyPoints).toHaveLength(5);
    expect(web.screen.keyPoints).toContain(giftsPoint("en"));
    expect(app.screen.keyPoints).toEqual(
      web.screen.keyPoints.filter((point: string) => point !== giftsPoint("en")),
    );
    expect(JSON.stringify(app.screen.keyPoints)).not.toMatch(/gift/i);
  });

  it("gives the apps a lead that names only the Terms of Use and the Privacy Policy", async () => {
    const web = await (await agreementGet(req("/api/v1/agreement?locale=en"))).json();
    const app = await (
      await agreementGet(req("/api/v1/agreement?locale=en", { headers: IOS }))
    ).json();
    expect(web.screen.lead).toMatch(/giving/);
    expect(app.screen.lead).toBe(
      "Please read and accept the Via Fidei Agreement to continue. It includes the Terms of Use and the Privacy Policy.",
    );
    for (const locale of ["es", "fr", "ko", "zh"]) {
      const one = await (
        await agreementGet(req(`/api/v1/agreement?locale=${locale}`, { headers: ANDROID }))
      ).json();
      expect(one.screen.lead, locale).toBe(DICTIONARIES[locale as "es"]!["agreement.leadApp"]);
      expect(one.screen.lead, locale).not.toBe(DICTIONARIES[locale as "es"]!["agreement.lead"]);
    }
  });

  it("does the same in the reader's language and on Android", async () => {
    const app = await (
      await agreementGet(req("/api/v1/agreement?locale=es", { headers: ANDROID }))
    ).json();
    expect(app.screen.keyPoints).toHaveLength(4);
    expect(app.screen.keyPoints).not.toContain(giftsPoint("es"));
    expect(app.screen.keyPoints[0]).toBe(DICTIONARIES.es!["agreement.point.arbitration"]);
  });

  it("marks Part 3 (Giving) as applying only on the website, with the note in the reader's language", async () => {
    const en = await (await agreementGet(req("/api/v1/agreement", { headers: IOS }))).json();
    expect(
      en.sections.map((part: { id: string; websiteOnly: boolean }) => [part.id, part.websiteOnly]),
    ).toEqual([
      ["terms-of-use", false],
      ["privacy-policy", false],
      ["giving", true],
    ]);
    expect(en.sections[2].websiteOnlyNote).toBe("Applies only to gifts made on the website");
    expect(en.sections[0]).not.toHaveProperty("websiteOnlyNote");
    expect(en.sections[1]).not.toHaveProperty("websiteOnlyNote");
    // The part keeps its heading and its sections: it is folded in the app, not taken out.
    expect(en.sections[2]).toMatchObject({ number: 3, heading: "Part 3. Giving", name: "Giving" });
    expect(en.sections[2].sections.map((s: { number: number }) => s.number)).toEqual([
      46, 47, 48, 49, 50, 51, 52, 53,
    ]);

    const ko = await (
      await agreementGet(req("/api/v1/agreement?locale=ko", { headers: ANDROID }))
    ).json();
    expect(ko.sections[2]).toMatchObject({
      id: "giving",
      websiteOnly: true,
      websiteOnlyNote: DICTIONARIES.ko!["agreement.websiteOnlyNote"],
    });
  });

  it("keeps the Agreement's words, version and hashes exactly the website's", async () => {
    const web = await (await agreementGet(req("/api/v1/agreement?locale=es"))).json();
    const app = await (
      await agreementGet(req("/api/v1/agreement?locale=es", { headers: IOS }))
    ).json();
    for (const field of ["version", "effectiveDate", "sha256", "shownSha256", "body", "locale"]) {
      expect(app[field], field).toEqual(web[field]);
    }
    expect(app.sha256).toBe(englishAgreement().sha256);
    expect(app.body).toBe(agreementTextFor("es")!.body);
    // Only the key points and the lead differ (the apps never mention giving).
    const { keyPoints: _webPoints, lead: _webLead, ...webScreen } = web.screen;
    const { keyPoints: _appPoints, lead: _appLead, ...appScreen } = app.screen;
    expect(appScreen).toEqual(webScreen);
  });

  it("answers the website and every other caller exactly as before", async () => {
    for (const headers of [
      {},
      { "x-client": "viafidei-web/1" },
      { "x-client": "someone-else" },
      { "x-client": "viafidei-ios" },
      { "x-client": "viafidei-ios/1 extra" },
      { "x-vf-app": "1" },
      { "user-agent": "ViaFidei/1.0.0 (ios; 26.0)" },
    ]) {
      const body = await (await agreementGet(req("/api/v1/agreement", { headers }))).json();
      expect(body.screen.keyPoints, JSON.stringify(headers)).toHaveLength(5);
      for (const part of body.sections) {
        expect(part, JSON.stringify(headers)).not.toHaveProperty("websiteOnly");
        expect(part, JSON.stringify(headers)).not.toHaveProperty("websiteOnlyNote");
      }
    }
  });

  it("names X-Client in Vary, and gives each answer its own ETag", async () => {
    const web = await agreementGet(req("/api/v1/agreement"));
    const app = await agreementGet(req("/api/v1/agreement", { headers: IOS }));
    for (const res of [web, app]) {
      expect(res.headers.get("vary")).toBe("Accept-Language, Authorization, X-Client");
      expect(res.headers.get("cache-control")).toContain("public");
    }
    expect(app.headers.get("etag")).not.toBe(web.headers.get("etag"));
    // The app's own ETag answers 304 to the app; the website's does not match it.
    const again = await agreementGet(
      req("/api/v1/agreement", {
        headers: { ...IOS, "if-none-match": app.headers.get("etag")! },
      }),
    );
    expect(again.status).toBe(304);
    const crossed = await agreementGet(
      req("/api/v1/agreement", {
        headers: { ...IOS, "if-none-match": web.headers.get("etag")! },
      }),
    );
    expect(crossed.status).toBe(200);
  });
});

describe("POST /api/v1/agreement/accept", () => {
  const body = {
    version: AGREEMENT_VERSION,
    sha256: englishAgreement().sha256,
    consents: { agreement: true, faith: true },
    appVersion: "1.0.0 (1)",
  };

  it("needs a signed-in app", async () => {
    authenticateAccessToken.mockResolvedValue(null);
    expect((await acceptPost(req("/api/v1/agreement/accept", { body }))).status).toBe(401);
  });

  it("records the acceptance with the platform, app version and a keyed address", async () => {
    acceptanceFindMany.mockResolvedValue([
      {
        version: AGREEMENT_VERSION,
        sha256: englishAgreement().sha256,
        platform: "ios",
        acceptedAt: new Date(),
      },
    ]);
    const res = await acceptPost(
      req("/api/v1/agreement/accept", {
        body,
        headers: { ...BEARER, "x-forwarded-for": "203.0.113.9" },
      }),
    );
    expect(res.status).toBe(200);
    const data = acceptanceCreate.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      userId: "u1",
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      shownLocale: "en",
      platform: "ios",
      method: "app-signin",
      appVersion: "1.0.0 (1)",
      consents: { agreement: true, faith: true },
    });
    expect(data.ipHmac).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(data)).not.toContain("203.0.113.9");
    expect((await res.json()).agreement.required).toBe(false);
  });

  it("refuses a stale version with 409 agreement_outdated and the current one", async () => {
    const res = await acceptPost(
      req("/api/v1/agreement/accept", {
        body: { ...body, sha256: "0".repeat(64) },
        headers: BEARER,
      }),
    );
    expect(res.status).toBe(409);
    const err = (await res.json()).error;
    expect(err).toMatchObject({
      code: "conflict",
      reason: "agreement_outdated",
      version: AGREEMENT_VERSION,
    });
    expect(acceptanceCreate).not.toHaveBeenCalled();
  });

  it("refuses an unchecked box", async () => {
    const res = await acceptPost(
      req("/api/v1/agreement/accept", {
        body: { ...body, consents: { agreement: true, faith: false } },
        headers: BEARER,
      }),
    );
    expect(res.status).toBe(400);
    expect(acceptanceCreate).not.toHaveBeenCalled();
  });
});

describe("the member's standing", () => {
  it("/me says the app must show the Agreement until it is accepted on this platform", async () => {
    acceptanceFindMany.mockResolvedValue([
      {
        version: AGREEMENT_VERSION,
        sha256: englishAgreement().sha256,
        platform: "web",
        acceptedAt: new Date("2026-12-06"),
      },
    ]);
    const me = await (await meGet(req("/api/v1/me", { headers: BEARER }))).json();
    expect(me.agreement).toMatchObject({
      required: true,
      version: AGREEMENT_VERSION,
      acceptedOnThisPlatform: false,
      accepted: { platform: "web" },
    });
  });

  it("an app that accepted 2026-12-06 is asked again for 2026-12-12, and once it accepts, its writes go through", async () => {
    // 2026-12-12 is material: an acceptance of the text before it no longer counts.
    const earlier = { version: "2026-12-06", sha256: "b".repeat(64) };
    versionFindMany.mockResolvedValue([{ ...earlier, material: false }]);
    const acceptedBefore = {
      ...earlier,
      platform: "ios",
      acceptedAt: new Date("2026-12-07T08:00:00Z"),
    };
    acceptanceFindMany.mockResolvedValue([acceptedBefore]);
    const asked = await (await meGet(req("/api/v1/me", { headers: BEARER }))).json();
    expect(asked.agreement).toMatchObject({
      required: true,
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      acceptedOnThisPlatform: false,
      accepted: null,
    });

    acceptanceFindMany.mockResolvedValue([
      {
        version: AGREEMENT_VERSION,
        sha256: englishAgreement().sha256,
        platform: "ios",
        acceptedAt: new Date("2026-12-12T08:00:00Z"),
      },
      acceptedBefore,
    ]);
    const me = await (await meGet(req("/api/v1/me", { headers: BEARER }))).json();
    expect(me.agreement).toMatchObject({
      required: false,
      acceptedOnThisPlatform: true,
      accepted: { version: AGREEMENT_VERSION, platform: "ios", at: "2026-12-12T08:00:00.000Z" },
    });
    // Its account writes go through.
    saveContent.mockResolvedValue({ ok: true });
    const res = await favoritePut(
      req("/api/v1/me/favorites/prayer/hail-mary", { method: "PUT", headers: BEARER }),
      { params: Promise.resolve({ type: "prayer", slug: "hail-mary" }) },
    );
    expect(res.status).not.toBe(403);
    expect(saveContent).toHaveBeenCalled();
  });

  it("refuses an account write with 403 agreement_required until then", async () => {
    const res = await favoritePut(
      req("/api/v1/me/favorites/prayer/hail-mary", { method: "PUT", headers: BEARER }),
      {
        params: Promise.resolve({ type: "prayer", slug: "hail-mary" }),
      },
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error.reason).toBe("agreement_required");
    expect(saveContent).not.toHaveBeenCalled();
  });
});

describe("GET /api/v1/readings/week", () => {
  it("answers seven days from start with the day and its readings", async () => {
    const res = await weekGet(req("/api/v1/readings/week?start=2026-11-29"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.start).toBe("2026-11-29");
    expect(body.end).toBe("2026-12-05");
    expect(body.calendar).toMatchObject({ available: true, id: "roman-us" });
    expect(body.days.map((d: { date: string }) => d.date)).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
    expect(body.days[0].day.isSunday).toBe(true);
    expect(body.days[0].readings.url).toBe(
      "https://etviafidei.com/liturgy/readings?date=2026-11-29",
    );
    expect(body.complete).toBe(true);
    // A week with every text in it never changes: cached long, with a strong ETag.
    expect(res.headers.get("cache-control")).toContain("max-age=86400");
    expect(res.headers.get("etag")).toMatch(/^"/);
    expect(res.headers.get("etag")).not.toMatch(/^W\//);
  });

  it("is cached like today's readings while a day has only references", async () => {
    loadReadingsView.mockImplementation(async (date: Date) =>
      VIEW(date.toISOString().slice(0, 10), date.getUTCDate() !== 1),
    );
    const res = await weekGet(req("/api/v1/readings/week?start=2026-11-29"));
    const body = await res.json();
    expect(body.complete).toBe(false);
    expect(body.days[2].readings.hasText).toBe(false);
    expect(res.headers.get("cache-control")).toBe(
      "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
    );
  });

  it("names the General Roman Calendar outside the United States", async () => {
    const body = await (
      await weekGet(req("/api/v1/readings/week?start=2026-11-29&country=FR"))
    ).json();
    expect(body.calendar).toMatchObject({ available: true, id: "roman-general" });
    expect(body.calendar.note).toBeTruthy();
  });

  it("never answers another Church with Roman readings", async () => {
    const res = await weekGet(
      req("/api/v1/readings/week?start=2026-11-29&church=maronite&lang=es"),
    );
    const body = await res.json();
    expect(body.calendar).toMatchObject({ church: "maronite", available: false, id: null });
    expect(body.calendar.message).toBeTruthy();
    // The seven dates are listed, each with no day and no readings: never Roman ones.
    expect(body.days).toHaveLength(7);
    for (const d of body.days) {
      expect(d.day).toBeNull();
      expect(d.readings).toBeNull();
    }
    expect(body.complete).toBe(false);
    expect(loadReadingsView).not.toHaveBeenCalled();
  });

  it("starts from today without start, and refuses an impossible start or a week past 2099", async () => {
    const today = await weekGet(req("/api/v1/readings/week"));
    expect(today.status).toBe(200);
    // "From today" changes daily: never the week-long cache.
    expect(today.headers.get("cache-control")).not.toContain("s-maxage=604800");
    expect((await weekGet(req("/api/v1/readings/week?start=2026-02-30"))).status).toBe(400);
    expect((await weekGet(req("/api/v1/readings/week?start=2099-12-28"))).status).toBe(400);
  });
});
