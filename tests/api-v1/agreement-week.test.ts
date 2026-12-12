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
/** The member's row, taken first by whatever changes their records; none once deleted. */
const memberRow = vi.fn();
vi.mock("@/lib/db/client", () => {
  const prisma = {
    $transaction: (run: (tx: unknown) => unknown) => run(prisma),
    $queryRaw: () => memberRow(),
    agreementAcceptance: {
      findMany: (...a: unknown[]) => acceptanceFindMany(...a),
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        ((await acceptanceFindMany({ where })) as Record<string, unknown>[]).find((row) =>
          ["version", "sha256", "platform"].every(
            (field) => where[field] === undefined || row[field] === where[field],
          ),
        ) ?? null,
      create: (...a: unknown[]) => acceptanceCreate(...a),
    },
    agreementVersion: {
      findUnique: async () => null,
      findMany: (...a: unknown[]) => versionFindMany(...a),
      create: async (args: { data: { sha256: string } }) => ({ sha256: args.data.sha256 }),
    },
  };
  return { prisma };
});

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
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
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
  memberRow.mockResolvedValue([{ id: "u1" }]);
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

// The apps 1.2 to 1.3.1 are installed and take every word of their screen from here: two
// boxes, the key points, "Agree and continue". They must go on working when the website and
// the apps from 1.4 ask with one box, so every field they read is pinned as it was.
describe("what the apps 1.2 to 1.3.1 read is still all there", () => {
  const IOS_131 = { "x-client": "viafidei-ios/18" };

  it("keeps the screen's words exactly, the two boxes' sentences among them", async () => {
    const { screen } = await (
      await agreementGet(req("/api/v1/agreement?locale=en", { headers: IOS_131 }))
    ).json();
    const { terms: _added, ...old } = screen;
    expect(old).toEqual({
      title: "Via Fidei Agreement",
      lead: "Please read and accept the Via Fidei Agreement to continue. It includes the Terms of Use and the Privacy Policy.",
      keyPointsHeading: "The points that matter most",
      keyPoints: [
        "Disputes are settled by individual arbitration, not in court, and class actions are waived. You can opt out within 30 days by emailing support@averentium.com (section 21).",
        "Via Fidei is not an official Church publication. Confirm Mass times and parish details with your parish.",
        "Your information is not sold and there is no advertising.",
        "Illegal use, such as hacking, bots, scraping or fraud, ends your access without warning.",
      ],
      read: "Read the Via Fidei Agreement",
      agreementCheckbox:
        "I agree to the Via Fidei Agreement, including the arbitration agreement and class action waiver in section 21, and to its Privacy Policy.",
      faithCheckbox:
        "I consent to Via Fidei keeping what I save, such as favorites, saved readings, journal entries, goals and milestones, and the days I pray (my prayer streak), which may show my faith, as the Privacy Policy describes. I can withdraw this by deleting those items, erasing my prayer streak or deleting my account.",
      englishGoverns: "The English text of the Agreement governs.",
      englishShown: "The Agreement is shown in English until a reviewed translation is ready.",
      missing: "Check the boxes to continue.",
      submit: "Agree and continue",
      accepted: "Agreement accepted.",
    });
  });

  it("keeps them written in every language, and every field beside them", async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const body = await (
        await agreementGet(req(`/api/v1/agreement?locale=${locale}`, { headers: IOS_131 }))
      ).json();
      const dict = DICTIONARIES[locale]!;
      expect(body.screen, locale).toMatchObject({
        title: dict["agreement.title"],
        lead: dict["agreement.leadApp"],
        keyPointsHeading: dict["agreement.keyPoints"],
        read: dict["agreement.read"],
        agreementCheckbox: dict["agreement.check.agreement"],
        faithCheckbox: dict["agreement.check.faith"],
        englishGoverns: dict["agreement.englishGoverns"],
        missing: dict["agreement.missing"],
        submit: dict["agreement.submit"],
        accepted: dict["agreement.accepted"],
      });
      for (const said of ["agreementCheckbox", "faithCheckbox", "missing", "submit"]) {
        expect(body.screen[said], `${locale} ${said}`).toEqual(expect.any(String));
        expect(body.screen[said].trim(), `${locale} ${said}`).not.toBe("");
      }
      expect(body.screen.keyPoints, locale).toHaveLength(4);
      expect(Object.keys(body).sort(), locale).toEqual(
        [
          "body",
          "changeSummary",
          "changes",
          "effectiveDate",
          "locale",
          "material",
          "privacyUrl",
          "requestedLocale",
          "screen",
          "sections",
          "sha256",
          "shownSha256",
          "termsUrl",
          "title",
          "translated",
          "url",
          "version",
        ].sort(),
      );
      expect(body.url, locale).toBe("https://etviafidei.com/agreement");
      expect(body.privacyUrl, locale).toBe("https://etviafidei.com/privacy");
    }
  });
});

// The one control (owner, 2026-12-11): "I Agree with Terms & Conditions", with the sentence
// in three pieces so that an app draws the box and the link as two stops in any word order.
describe("the one control's words, for the website and the apps from 1.4", () => {
  it("names the Terms & Conditions page and the control, in English", async () => {
    const body = await (await agreementGet(req("/api/v1/agreement?locale=en"))).json();
    expect(body.termsUrl).toBe("https://etviafidei.com/terms");
    expect(body.screen.terms).toEqual({
      title: "Terms & Conditions",
      privacyTitle: "Privacy Policy",
      checkbox: "I Agree with Terms & Conditions",
      checkboxParts: { before: "I Agree with ", link: "Terms & Conditions", after: "" },
      missing: "Check this box to continue.",
      updatedTitle: "The Terms & Conditions were updated",
      changesHeading: "What changed",
      submit: "Continue",
      accepted: "You agreed to the Terms & Conditions.",
    });
  });

  it("gives them in every language, the pieces making the box's name, to both callers", async () => {
    const names = new Set<string>();
    for (const locale of SUPPORTED_LOCALES) {
      const [web, app] = await Promise.all(
        [{}, { "x-client": "viafidei-android/9" }].map(async (headers) =>
          (await agreementGet(req(`/api/v1/agreement?locale=${locale}`, { headers }))).json(),
        ),
      );
      expect(app.screen.terms, locale).toEqual(web.screen.terms);
      expect(app.termsUrl, locale).toBe(web.termsUrl);
      const { checkbox, checkboxParts, ...rest } = app.screen.terms;
      expect(checkboxParts.before + checkboxParts.link + checkboxParts.after, locale).toBe(
        checkbox,
      );
      expect(checkboxParts.link.trim(), locale).toBe(checkboxParts.link);
      expect(checkboxParts.link, locale).not.toBe("");
      for (const [key, words] of Object.entries(rest)) {
        expect(words, `${locale} ${key}`).toEqual(expect.any(String));
        expect((words as string).trim(), `${locale} ${key}`).not.toBe("");
        expect(words, `${locale} ${key}`).not.toMatch(/[[\]{}]/);
      }
      // The apps never mention giving, in these words either.
      expect(JSON.stringify(app.screen.terms), locale).not.toMatch(
        /giv(e|ing)|gift|donat|donac|don[io]s? |spende|ofiar|dar[oó]w|기부|奉献|捐/i,
      );
      names.add(checkbox);
    }
    expect(names.size).toBe(SUPPORTED_LOCALES.length);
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

  /** The member's records: none until one is made, then that one. */
  function recordsFromNow() {
    const rows: { version: string; sha256: string; platform: string; acceptedAt: Date }[] = [];
    acceptanceFindMany.mockImplementation(async () => [...rows]);
    acceptanceCreate.mockImplementation(
      async ({ data }: { data: { version: string; sha256: string; platform: string } }) => {
        rows.push({ ...data, acceptedAt: new Date() });
        return { id: `a${rows.length}`, acceptedAt: new Date() };
      },
    );
  }

  // The apps 1.2 to 1.3.1 (two boxes) and 1.4 (one control) send the very same body.
  it("records the acceptance with the platform, app version and a keyed address", async () => {
    recordsFromNow();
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

  it("answers the same, and records nothing more, when its answer was lost and it is sent again", async () => {
    recordsFromNow();
    const send = () => acceptPost(req("/api/v1/agreement/accept", { body, headers: BEARER }));
    const first = await (await send()).json();
    const again = await send();
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(first);
    expect(first.agreement).toMatchObject({ required: false, acceptedOnThisPlatform: true });
    expect(acceptanceCreate).toHaveBeenCalledTimes(1);
  });

  it("records it where the device had agreed to an earlier version, even one that still holds", async () => {
    const earlier = { version: "2026-12-04", sha256: "b".repeat(64) };
    versionFindMany.mockResolvedValue([{ ...earlier, material: true }]);
    acceptanceFindMany.mockResolvedValue([
      { ...earlier, platform: "ios", acceptedAt: new Date("2026-12-05T08:00:00Z") },
    ]);
    const res = await acceptPost(req("/api/v1/agreement/accept", { body, headers: BEARER }));
    expect(res.status).toBe(200);
    expect(acceptanceCreate).toHaveBeenCalledTimes(1);
    expect(acceptanceCreate.mock.calls[0]![0].data.version).toBe(AGREEMENT_VERSION);
  });

  it("says the sign-in has ended when the account was deleted on the way, and records nothing", async () => {
    memberRow.mockResolvedValue([]);
    const res = await acceptPost(req("/api/v1/agreement/accept", { body, headers: BEARER }));
    expect(res.status).toBe(401);
    expect((await res.json()).error).toMatchObject({
      code: "unauthorized",
      reason: "invalid_token",
    });
    expect(acceptanceCreate).not.toHaveBeenCalled();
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
      // Still named, so that the app can tell what changed since.
      lastAccepted: { version: "2026-12-06", platform: "ios", at: "2026-12-07T08:00:00.000Z" },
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
