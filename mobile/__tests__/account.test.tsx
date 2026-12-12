import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";

import {
  AccountApi,
  accountErrorKey,
  visibleKeyPoints,
import { MemoryCache } from "@/api/cache";
  websiteOnlyPart,
  type AgreementDoc,
  type AgreementPart,
} from "@/api/account";
import { ApiClient } from "@/api/client";
import { ApiError } from "@/api/errors";
import { Session, type SecretStore } from "@/api/session";
import { ageFrom, strongPassword } from "../app/account/sign-up";
import { AgreementBlock } from "@/screens/AgreementBlock";
import { agreementBlocks, agreementParts } from "@/screens/LegalText";
import { accountErrorText, minutesFrom, networkHeldText } from "@/account/messages";
import { translate, type Locale, type MessageKey, type Translate } from "@/i18n";
import { mergeFavorites, settingsFromServer, settingsPatchFor } from "@/sync/account";

jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock("expo-crypto", () => ({ getRandomBytes: (n: number) => new Uint8Array(n).fill(7) }));
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    expoConfig: { version: "1.0.0", ios: { buildNumber: "3" } },
    deviceName: "Emma's iPhone",
  },
}));

const memory = (): SecretStore => {
  const m = new Map<string, string>();
  return {
    get: async (k) => m.get(k) ?? null,
    set: async (k, v) => void m.set(k, v),
    delete: async (k) => void m.delete(k),
  };
};
const TOKENS = {
  accessToken: "vfa_x",
  accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
  refreshToken: "vfr_x",
  refreshTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
};
const DOC: AgreementDoc = {
  version: "2026-12-01",
  effectiveDate: "2026-12-01",
  sha256: "a".repeat(64),
  locale: "en",
  title: "Via Fidei Agreement",
  url: "https://etviafidei.com/agreement",
  screen: {
    title: "Via Fidei Agreement",
    lead: "Please read and accept the Via Fidei Agreement to continue.",
    keyPointsHeading: "Key points",
    keyPoints: ["Disputes are settled by individual arbitration."],
    read: "Read the Via Fidei Agreement",
    agreementCheckbox: "I agree to the Via Fidei Agreement.",
    faithCheckbox: "I consent to Via Fidei keeping the favorites I save.",
    englishGoverns: "The English text of the Agreement governs.",
    englishShown: null,
    missing: "Check the boxes to continue.",
    submit: "Agree and continue",
    accepted: "Agreement accepted.",
  },
};

function harness(agreementLive: boolean) {
  const sent: { method: string; url: string; body: Record<string, unknown> | null }[] = [];
  const fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    sent.push({ method: init?.method ?? "GET", url, body });
    const json = (status: number, data: unknown) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    if (url.includes("/agreement?") || url.endsWith("/agreement")) {
      return agreementLive ? json(200, DOC) : json(404, { error: { code: "not_found" } });
    }
    if (url.endsWith("/auth/login"))
      return json(200, { user: { id: "u1", email: "e@x.org" }, tokens: TOKENS });
    if (url.endsWith("/auth/register"))
      return json(201, { user: { id: "u1", email: "e@x.org" }, tokens: TOKENS });
    return json(404, { error: { code: "not_found" } });
  });
  const session = new Session(memory(), async () => null);
  const client = new ApiClient({
    baseUrl: () => "https://etviafidei.com/api/v1",
    locale: () => "en",
    fetch,
    cache: null,
    sleep: async () => undefined,
    getAccessToken: () => session.accessToken(),
  });
  return { api: new AccountApi(client, session, (n) => new Uint8Array(n).fill(1)), sent, session };
}

describe("the Agreement step hides until the live API serves it", () => {
  it("sends no Agreement or app version while GET /agreement is 404", async () => {
    const { api, sent, session } = harness(false);
    expect(await api.agreement("en")).toBeNull();
    await api.register({
      email: "e@x.org",
      password: "Aa1!aaaaaaaa",
      firstName: "Emma",
      lastName: "Dawson",
      language: "en",
      registrationToken: "t",
      agreement: null,
      birth: { month: 5, year: 1990, parentConsent: false },
    });
    const reg = sent.find((s) => s.url.endsWith("/auth/register"))!;
    expect(reg.body).not.toHaveProperty("agreement");
    // The shared age contract: month and year sent, no consent field for an adult.
    expect(reg.body).toMatchObject({ birthMonth: 5, birthYear: 1990 });
    expect(reg.body).not.toHaveProperty("parentConsent");
    expect(reg.body!.device).toEqual({
      name: "Emma's iPhone",
      platform: "ios",
      installId: expect.stringMatching(/^[A-Za-z0-9_-]{32}$/),
    });
    expect(await session.signedIn()).toBe(true);
  });

  it("sends the accepted version, hash and both consents once it is live", async () => {
    const { api, sent } = harness(true);
    const doc = await api.agreement("en");
    expect(doc?.sha256).toBe(DOC.sha256);
    await api.register({
      email: "e@x.org",
      password: "Aa1!aaaaaaaa",
      firstName: "Emma",
      lastName: "Dawson",
      language: "en",
      registrationToken: "t",
      agreement: {
        version: DOC.version,
        sha256: DOC.sha256,
        shownLocale: "en",
        consents: { agreement: true, faith: true },
      },
      birth: { month: 11, year: 2010, parentConsent: true },
    });
    const reg = sent.find((s) => s.url.endsWith("/auth/register"))!;
    expect(reg.body).toMatchObject({ birthMonth: 11, birthYear: 2010, parentConsent: true });
    expect(reg.body!.agreement).toEqual({
      version: DOC.version,
      sha256: DOC.sha256,
      shownLocale: "en",
      consents: { agreement: true, faith: true },
    });
    expect((reg.body!.device as Record<string, unknown>).appVersion).toBe("1.0.0 (3)");
  });
});

describe("the Agreement check tells a server without it from no answer", () => {
  const api = (answer: () => Response) =>
    new AccountApi(
      new ApiClient({
        baseUrl: () => "https://etviafidei.com/api/v1",
        locale: () => "en",
        fetch: async () => answer(),
        cache: null,
        sleep: async () => undefined,
        maxAttempts: 1,
      }),
      new Session(memory(), async () => null),
    );
  const json = (status: number, data: unknown) => () =>
    new Response(JSON.stringify(data), { status });
  it("404 is absent, 200 is live, a 503 or no connection is unknown (and asked again)", async () => {
    expect((await api(json(404, {})).agreementCheck("en")).state).toBe("absent");
    expect((await api(json(200, DOC)).agreementCheck("en")).state).toBe("live");
    expect((await api(json(503, {})).agreementCheck("en")).state).toBe("unknown");
    const offline = api(() => {
      throw new TypeError("Network request failed");
    });
    expect(await offline.agreementCheck("en")).toEqual({
      doc: null,
    // Why it is not there goes with the answer: the pages say the right thing.
    expect((await api(json(503, {})).agreementCheck("en")).error).toMatchObject({ status: 503 });
    expect((await api(json(404, {})).agreementCheck("en")).error).toMatchObject({ status: 404 });
    // An answer that is not the Agreement is no Agreement: an acceptance names its sha256.
    expect(await api(json(200, { hello: "x" })).agreementCheck("en")).toEqual({
      doc: null,
      state: "unknown",
    });
  });
});

describe("the Agreement's text is kept on this device (1.4, D8)", () => {
  /** One phone with its saved copies, in `locale`, on a network that a test can cut. */
  function phone() {
    const net = { up: true, locale: "en", doc: DOC };
    const asked: { url: string; headers: Record<string, string> }[] = [];
    const fetch = async (url: string, init?: RequestInit) => {
      if (!net.up) throw new TypeError("Network request failed");
      const headers = init?.headers as Record<string, string>;
      asked.push({ url, headers });
      const etag = `"${net.doc.sha256}"`;
      if (headers["If-None-Match"] === etag) return new Response(null, { status: 304 });
      const locale = new URL(url).searchParams.get("locale")!;
      return new Response(JSON.stringify({ ...net.doc, locale }), {
        status: 200,
        headers: { ETag: etag },
      });
    };
    const cache = new MemoryCache();
    /** The app opened again: what the run remembered is gone, what the device kept is not. */
    const launch = () =>
      new AccountApi(
        new ApiClient({
          baseUrl: () => "https://etviafidei.com/api/v1",
          locale: () => net.locale as Locale,
          fetch,
          cache,
          sleep: async () => undefined,
          maxAttempts: 1,
        }),
        new Session(memory(), async () => null),
      );
    return { net, asked, launch };
  }

  it("offline, the copy of this language is the answer, marked as one, and the server is asked again next time", async () => {
    const { net, asked, launch } = phone();
    expect(await launch().agreementCheck("en")).toEqual({ doc: DOC, state: "live" });
    net.up = false;
    const api = launch();
    expect(await api.agreementCheck("en")).toEqual({ doc: DOC, state: "live", saved: true });
    net.up = true;
    expect((await api.agreementCheck("en")).saved).toBeUndefined();
    expect(asked).toHaveLength(2);
    // The server's own answer is remembered for the run.
    await api.agreementCheck("en");
    expect(asked).toHaveLength(2);
  });

  it("read without asking the server: this language's copy, else another's, named; none before any was kept", async () => {
    const { net, launch } = phone();
    expect(await launch().savedAgreement("en")).toBeNull();
    net.locale = "es";
    await launch().agreementCheck("es");
    net.up = false;
    expect(await launch().savedAgreement("es")).toMatchObject({
      locale: "es",
      doc: { locale: "es", sha256: DOC.sha256 },
    });
    expect(await launch().savedAgreement("ko")).toMatchObject({ locale: "es" });
    // English before any other language.
    net.up = true;
    net.locale = "en";
    await launch().agreementCheck("en");
    expect(await launch().savedAgreement("ko")).toMatchObject({ locale: "en" });
  });

  it("asked fresh: past any copy the network keeps, and an unchanged text is not sent again", async () => {
    const { net, asked, launch } = phone();
    const api = launch();
    await api.agreementCheck("en");
    expect(asked[0]!.headers["Cache-Control"]).toBeUndefined();
    expect(await api.agreementCheck("en", true)).toEqual({ doc: DOC, state: "live" });
    expect(asked[1]!.headers).toMatchObject({
      "Cache-Control": "no-cache",
      "If-None-Match": `"${DOC.sha256}"`,
    });
    net.doc = { ...DOC, version: "2026-12-12", sha256: "b".repeat(64) };
    expect((await api.agreementCheck("en", true)).doc?.version).toBe("2026-12-12");
      state: "unknown",
      error: expect.objectContaining({ code: "offline" }),
    });
    expect(await offline.agreement("en")).toBeNull();
  });
});

describe("account errors in the member's words", () => {
  it.each([
    [new ApiError("unauthorized", 401, { reason: "invalid_credentials" }), "site:auth.invalid"],
    [
      new ApiError("rate_limited", 429, { reason: "account_locked" }),
      "site:auth.error.accountLocked",
    ],
    [new ApiError("conflict", 409, { reason: "email_taken" }), "site:auth.error.exists"],
    [
      new ApiError("unauthorized", 401, { reason: "wrong_password" }),
      "site:account.delete.wrongPassword",
    ],
    [new ApiError("offline", 0), "account.offline"],
    [
      new ApiError("invalid_request", 400, { reason: "birth_date_required" }),
      "account.age.invalid",
    ],
    // The app's own sentence: the website's adds that it can be used without an account.
    [new ApiError("invalid_request", 400, { reason: "age_too_young" }), "account.age.tooYoung"],
    [
      new ApiError("invalid_request", 400, { reason: "parent_consent_required" }),
      "site:auth.age.parentMissing",
    ],
    [new Error("x"), "site:auth.error.generic"],
  ])("%s", (e, key) => expect(accountErrorKey(e)).toBe(key));
});

describe("merging favorites with the account", () => {
  const fav = (slug: string, savedAt = "2026-11-01T00:00:00Z") => ({
    id: slug,
    type: "prayer" as const,
    slug,
    title: slug,
    savedAt,
  });
  const srv = (slug: string) => ({
    favoriteId: `f-${slug}`,
    savedAt: "2026-11-02T00:00:00Z",
    item: { id: slug, type: "prayer", slug, title: slug },
  });
  it("first merge keeps both and sends what only the phone had", () => {
    const r = mergeFavorites([fav("hail-mary")], [srv("our-father")], [], true);
    expect(r.items.map((i) => i.slug).sort()).toEqual(["hail-mary", "our-father"]);
    expect(r.toPut).toEqual([{ op: "put", type: "prayer", slug: "hail-mary" }]);
  });
  it("a favorite removed on another device goes; one new here is sent", () => {
    const r = mergeFavorites(
      [fav("hail-mary"), fav("glory-be")],
      [srv("our-father")],
      ["prayer:hail-mary", "prayer:our-father"],
      false,
    );
    expect(r.items.map((i) => i.slug).sort()).toEqual(["glory-be", "our-father"]);
    expect(r.toPut.map((p) => p.slug)).toEqual(["glory-be"]);
  });
});

describe("settings from the account", () => {
  it("maps the website's names and keeps Same as phone when the languages match", () => {
    expect(
      settingsFromServer(
        {
          language: "en",
          prayerLanguage: "la",
          theme: "dark",
          audioVoice: "male",
          audioRate: 1.25,
          myParish: null,
        },
        ["en-US"],
      ),
    ).toEqual({
      locale: null,
      prayerLanguage: "la",
      appearance: "dark",
      voice: "male",
      rate: 1.25,
      myParish: null,
    });
    expect(settingsFromServer({ language: "es" }, ["en-US"]).locale).toBe("es");
    expect(settingsFromServer({ theme: "sepia" as never, audioRate: 2 as never }, ["en"])).toEqual(
      {},
    );
  });
});

describe("sign-up checks", () => {
  const now = new Date("2026-11-28T12:00:00Z");
  it("age from month and year, counting the birthday month as not yet reached", () => {
    expect(ageFrom("11", "2013", now)).toBe(12);
    expect(ageFrom("10", "2013", now)).toBe(13);
    expect(ageFrom("13", "2000", now)).toBeNull();
    expect(ageFrom("5", "2030", now)).toBeNull();
    // The shared contract: currentYear - birthYear - (birthMonth >= currentMonth ? 1 : 0).
    expect(ageFrom(11, 2008, now)).toBe(17);
    expect(ageFrom(10, 2008, now)).toBe(18);
    expect(ageFrom(12, 2026, now)).toBeNull();
    expect(ageFrom(1, 2026, now)).toBe(0);
    expect(ageFrom(null, 1990, now)).toBeNull();
    expect(ageFrom(5, 1899, now)).toBeNull();
  });
  it("the website's password rule", () => {
    expect(strongPassword("short")).toBe(false);
    expect(strongPassword("Correct horse 1!")).toBe(true);
    // The website's rule since 2026-12-12: 8 characters, each of the four kinds.
    expect(strongPassword("Aa1!Pray")).toBe(true);
    expect(strongPassword("Aa1!Pra")).toBe(false);
    expect(strongPassword("aa1!pray")).toBe(false);
    expect(strongPassword("AA1!PRAY")).toBe(false);
    expect(strongPassword("Aaa!Pray")).toBe(false);
    expect(strongPassword("Aa1aPray")).toBe(false);
    // As on the website, a space is not the special character.
    expect(strongPassword("Aa1 Pray")).toBe(false);
  });
});

describe("the Agreement's full text", () => {
  it("turns Parts and sections into headings", () => {
    expect(
      agreementBlocks(
        "# Via Fidei Agreement\n\n## Part 1\n\n### 1. Who we are\nWe are **Averentium**.\n- one\n- two",
      ),
    ).toEqual([
      { kind: "h1", text: "Via Fidei Agreement" },
      { kind: "h2", text: "Part 1" },
      { kind: "h3", text: "1. Who we are" },
      { kind: "p", text: "We are Averentium." },
      { kind: "li", text: "one" },
      { kind: "li", text: "two" },
    ]);
  });
});

describe("the clickwrap", () => {
  it("boxes start unchecked, the button stays enabled, and an unchecked box is named", async () => {
    const said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => undefined);
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
    const onSubmit = jest.fn();
    let checks = { agreement: false, faith: false, guardian: false };
    const ui = () => (
      <AgreementBlock
        doc={DOC}
        checks={checks}
        onChecks={(c) => (checks = c)}
        askGuardian={false}
        onSubmit={onSubmit}
      />
    );
    const r = await render(ui());
    const boxes = await screen.findAllByRole("checkbox");
    expect(boxes).toHaveLength(2);
    expect(boxes[0]!.props.accessibilityState).toEqual({ checked: false });
    // No error is drawn before the button is pressed.
    expect(screen.queryByTestId("check-agreement-error")).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(
      "Check the boxes to continue.",
      { queue: true },
    );
    // Seen, not only heard: each unchecked box says why, right under it, and with the box.
    expect(screen.getByTestId("check-agreement-error")).toHaveTextContent(
      "Check this box to continue.",
    );
    expect(screen.getByTestId("check-faith-error")).toHaveTextContent(
      "Check this box to continue.",
    );
    expect(screen.getByTestId("check-agreement").props.accessibilityValue).toMatchObject({
      text: "Check this box to continue.",
    });
    // Ticking a box clears its own error only.
    checks = { agreement: true, faith: false, guardian: false };
    await r.rerender(ui());
    expect(screen.queryByTestId("check-agreement-error")).toBeNull();
    expect(screen.getByTestId("check-agreement").props.accessibilityValue?.text).toBeUndefined();
    expect(screen.getByTestId("check-faith-error")).toBeTruthy();
    checks = { agreement: true, faith: true, guardian: false };
    await r.rerender(ui());
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(onSubmit).toHaveBeenCalled();
    await act(() => new Promise((r) => setTimeout(r, 400))); // the focus move runs
    said.mockRestore();
  });
});

describe("the apps' Agreement never mentions giving", () => {
  it("drops the key point whose id names giving, never by its words or place", () => {
    expect(
      visibleKeyPoints({
        keyPoints: [
          { id: "arbitration", text: "Disputes are settled by individual arbitration." },
          { id: "gifts", text: "Gifts go to Averentium LLC." },
          { id: "notSold", text: "Your information is not sold." },
        ],
      }).map((p) => p.text),
    ).toEqual(["Disputes are settled by individual arbitration.", "Your information is not sold."]);
    expect(
      visibleKeyPoints({
        keyPoints: ["One.", "About gifts.", "Three."],
        keyPointIds: ["arbitration", "giving", "notSold"],
      }).map((p) => p.text),
    ).toEqual(["One.", "Three."]);
    // Plain sentences without ids are shown as the server sent them (it already filtered).
    expect(visibleKeyPoints({ keyPoints: ["A.", "B."] }).map((p) => p.text)).toEqual(["A.", "B."]);
    expect(visibleKeyPoints({ keyPoints: ["", { text: null }] as never })).toEqual([]);
  });

  it("the clickwrap lists only the points that are shown", async () => {
    const doc = {
      ...DOC,
      screen: {
        ...DOC.screen,
        keyPoints: [
          { id: "arbitration", text: "Disputes are settled by individual arbitration." },
          { id: "giving", text: "Gifts go to Averentium LLC." },
        ],
      },
    };
    await render(
      <AgreementBlock
        doc={doc}
        checks={{ agreement: false, faith: false, guardian: false }}
        onChecks={() => undefined}
        askGuardian={false}
        onSubmit={() => undefined}
      />,
    );
    expect(screen.getByLabelText("Disputes are settled by individual arbitration.")).toBeTruthy();
    expect(screen.queryByText(/Gifts/)).toBeNull();
  });

  const PARTS: AgreementPart[] = [
    { id: "terms-of-use", number: 1, heading: "Part 1. Terms of Use" },
    { id: "privacy-policy", number: 2, heading: "Part 2. Privacy Policy" },
    { id: "giving", number: 3, heading: "Part 3. Giving" },
  ];

  it("Part 3 is folded under the server's note; an older server's answer still folds it by id", () => {
    const fromServer = PARTS.map((p) => ({
      ...p,
      websiteOnly: p.id === "giving",
      ...(p.id === "giving" ? { websiteOnlyNote: "Solo para donativos en el sitio web" } : {}),
    }));
    expect(websiteOnlyPart(fromServer[2]!, fromServer, "fallback")).toEqual({
      folded: true,
      note: "Solo para donativos en el sitio web",
    });
    expect(websiteOnlyPart(fromServer[0]!, fromServer, "fallback").folded).toBe(false);
    expect(websiteOnlyPart(PARTS[2]!, PARTS, "Applies only to gifts made on the website")).toEqual({
      folded: true,
      note: "Applies only to gifts made on the website",
    });
    expect(websiteOnlyPart(PARTS[1]!, PARTS, "x").folded).toBe(false);
    // The server decides when it says anything: a Part it does not mark stays open.
    const none = PARTS.map((p) => ({ ...p, websiteOnly: false }));
    expect(websiteOnlyPart(none[2]!, none, "x").folded).toBe(false);
  });

  it("the text is cut at its Parts, matched by heading, else by place", () => {
    const blocks = agreementBlocks(
      "# Via Fidei Agreement\n\nIntro.\n\n# Part 1. Terms of Use\n\n## 1. About\nText.\n\n# Parte 2. Privacidad\n\nP2.\n\n# Part 3. Giving\n\n## 46. What a gift is\nG.",
    );
    const { preamble, parts } = agreementParts(blocks, PARTS);
    expect(preamble).toEqual([{ kind: "p", text: "Intro." }]);
    expect(parts.map((p) => [p.heading, p.part?.id])).toEqual([
      ["Part 1. Terms of Use", "terms-of-use"],
      ["Parte 2. Privacidad", "privacy-policy"],
      ["Part 3. Giving", "giving"],
    ]);
    expect(parts[2]!.blocks).toEqual([
      { kind: "h2", text: "46. What a gift is" },
      { kind: "p", text: "G." },
    ]);
  });

  it("tables read row by row with their column names; rules are dropped", () => {
    expect(
      agreementBlocks(
        "Before.\n\n| Name | How long |\n| ---- | -------- |\n| vf_session | 14 days |\n| vf_locale | 1 year |\n\n---\n\nAfter.",
      ),
    ).toEqual([
      { kind: "p", text: "Before." },
      {
        kind: "row",
        text: "Name: vf_session. How long: 14 days",
        cells: [
          { head: "Name", text: "vf_session" },
          { head: "How long", text: "14 days" },
        ],
      },
      {
        kind: "row",
        text: "Name: vf_locale. How long: 1 year",
        cells: [
          { head: "Name", text: "vf_locale" },
          { head: "How long", text: "1 year" },
        ],
      },
      { kind: "p", text: "After." },
    ]);
  });
});

describe("refusals the server words as a plain reason", () => {
  it('reads { error: "age_too_young" } the same as { error: { reason } }', async () => {
    const client = new ApiClient({
      baseUrl: () => "https://etviafidei.com/api/v1",
      locale: () => "en",
      fetch: async () => new Response(JSON.stringify({ error: "age_too_young" }), { status: 400 }),
      cache: null,
      sleep: async () => undefined,
    });
    await expect(client.send("POST", "/auth/register", {})).rejects.toMatchObject({
      status: 400,
      reason: "age_too_young",
    });
  });
});

/** A translator for a language, as useT() gives one. */
const tIn = (locale: Locale): Translate =>
  Object.assign(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
    { locale, speechLanguage: locale },
  );

describe("sign-in held for the network (429 network_held)", () => {
  const held = (retryAfter?: number) =>
    new ApiError("rate_limited", 429, { reason: "network_held", retryAfter });

  it("says how long, that the account is not locked, and what lets the member in now", () => {
    const text = accountErrorText(tIn("en"), held(600));
    expect(text).toBe(
      "Too many wrong passwords have come from this network, so logging in from it is paused for 10 minutes. Your account is not locked. To log in now, reset your password, or try again on another network, such as mobile data.",
    );
    expect(text).not.toMatch(/browser/);
  });

  it("minutes are whole and at least one, and the words agree with the number", () => {
    expect(minutesFrom(1)).toBe(1);
    expect(minutesFrom(60)).toBe(1);
    expect(minutesFrom(61)).toBe(2);
    expect(minutesFrom(undefined)).toBeNull();
    expect(minutesFrom(0)).toBeNull();
    expect(networkHeldText(tIn("en"), 60)).toContain("paused for 1 minute.");
    expect(networkHeldText(tIn("en"), undefined)).toContain("paused for a few minutes.");
    expect(networkHeldText(tIn("pl"), 60)).toContain("na 1 minutę");
    expect(networkHeldText(tIn("pl"), 180)).toContain("na 3 minuty");
    expect(networkHeldText(tIn("pl"), 300)).toContain("na 5 minut");
    expect(networkHeldText(tIn("pl"), 720)).toContain("na 12 minut");
    expect(networkHeldText(tIn("fr"), 900)).toContain("pendant 15 minutes");
    expect(networkHeldText(tIn("ko"), 900)).toContain("15분 동안");
    // Every language has its own sentence and a number in it.
    for (const l of ["es", "it", "de", "pt", "la", "tl", "vi", "zh"] as Locale[]) {
      const said = networkHeldText(tIn(l), 900);
      expect(said).toContain("15");
      expect(said).not.toContain("{");
      expect(said).not.toBe(networkHeldText(tIn("en"), 900));
    }
  });

  it("other refusals keep their words; the age answers have their numbers filled in", () => {
    expect(
      accountErrorText(tIn("en"), new ApiError("rate_limited", 429, { reason: "account_locked" })),
    ).toMatch(/held for up to 15 minutes/);
    expect(
      accountErrorText(
        tIn("en"),
        new ApiError("invalid_request", 400, { reason: "age_too_young" }),
      ),
    ).toBe("Via Fidei accounts are for people 13 and older.");
  });
});

describe("Forgot password sends this install's id", () => {
  const harnessFor = (accepts: (body: Record<string, unknown>) => boolean) => {
    const bodies: Record<string, unknown>[] = [];
    const client = new ApiClient({
      baseUrl: () => "https://etviafidei.com/api/v1",
      locale: () => "en",
      fetch: async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        bodies.push(body);
        return accepts(body)
          ? new Response(JSON.stringify({ sent: true }), { status: 202 })
          : new Response(JSON.stringify({ error: { code: "invalid_request" } }), {
              status: 400,
            });
      },
      cache: null,
      sleep: async () => undefined,
    });
    const session = new Session(memory(), async () => null);
    return { api: new AccountApi(client, session, (n) => new Uint8Array(n).fill(1)), bodies };
  };

  it("the email and { device: { platform, installId } }, the same id as at sign-in", async () => {
    const { api, bodies } = harnessFor(() => true);
    await api.forgotPassword("emma@example.org");
    expect(bodies).toEqual([
      {
        email: "emma@example.org",
        device: { platform: "ios", installId: expect.stringMatching(/^[A-Za-z0-9_-]{16,128}$/) },
      },
    ]);
  });

  it("a server from before the field (strict body, 400) gets the address alone", async () => {
    const { api, bodies } = harnessFor((b) => !("device" in b));
    await expect(api.forgotPassword("emma@example.org")).resolves.toEqual({ sent: true });
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual({ email: "emma@example.org" });
  });
});

describe("withdrawn favorites and My parish from the account", () => {
  it("a favorite the account marks withdrawn stays, marked with its reason", () => {
    const merged = mergeFavorites(
      [],
      [
        {
          favoriteId: "f1",
          savedAt: "2026-11-01T00:00:00Z",
          item: { id: "p1", type: "parish", slug: "saint-gone", title: "Saint Gone" },
          withdrawn: { reason: "closed" },
        },
        {
          favoriteId: "f2",
          savedAt: "2026-11-02T00:00:00Z",
          item: { id: "x1", type: "prayer", slug: "hail-mary", title: "Hail Mary" },
          withdrawn: null,
        },
      ],
      [],
      true,
    );
    expect(merged.items.find((f) => f.slug === "saint-gone")?.withdrawn).toEqual({
      reason: "closed",
    });
    expect(merged.items.find((f) => f.slug === "hail-mary")).not.toHaveProperty("withdrawn");
  });

  it("myParishWithdrawn becomes the notice; null clears it; a server without it changes nothing", () => {
    const base = { language: "en", theme: "light" as const, myParish: null };
    expect(
      settingsFromServer(
        {
          ...base,
          myParishWithdrawn: {
            id: "p9",
            name: "Saint Gone",
            nameOriginal: null,
            reason: "not_in_communion",
          },
        },
        ["en-US"],
      ).parishNotice,
    ).toEqual({
      id: "p9",
      name: "Saint Gone",
      nameOriginal: null,
      reason: "not_in_communion",
      source: "account",
    });
    expect(
      settingsFromServer({ ...base, myParishWithdrawn: null }, ["en-US"]).parishNotice,
    ).toBeNull();
    expect(settingsFromServer(base, ["en-US"])).not.toHaveProperty("parishNotice");
  });

  it("My parish is sent only when the member changed it; a dismissal only when there is one", () => {
    const s = {
      locale: null,
      prayerLanguage: null,
      appearance: "dark" as const,
      voice: "female" as const,
      rate: 1 as const,
      myParish: {
        id: "p2",
        slug: "saint-new",
        title: "Saint New",
        place: null,
        country: null,
        url: "",
      },
    };
    const quiet = settingsPatchFor(s, ["en-US"], { parishChanged: false, dismissNotice: false });
    expect(quiet).toEqual({
      language: "en",
      prayerLanguage: null,
      theme: "dark",
      audioVoice: "female",
      audioRate: 1,
    });
    expect(quiet).not.toHaveProperty("myParish");
    expect(
      settingsPatchFor(s, ["en-US"], { parishChanged: true, dismissNotice: false }).myParish,
    ).toEqual({ id: "p2" });
    expect(
      settingsPatchFor({ ...s, myParish: null }, ["en-US"], {
        parishChanged: true,
        dismissNotice: false,
      }).myParish,
    ).toBeNull();
    expect(
      settingsPatchFor(s, ["en-US"], { parishChanged: false, dismissNotice: true }),
    ).toMatchObject({ myParishWithdrawn: null });
  });
});
