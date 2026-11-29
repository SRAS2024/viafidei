import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";

import { AccountApi, accountErrorKey, type AgreementDoc } from "@/api/account";
import { ApiClient } from "@/api/client";
import { ApiError } from "@/api/errors";
import { Session, type SecretStore } from "@/api/session";
import { agreementBlocks } from "../app/account/agreement-text";
import { ageFrom, strongPassword } from "../app/account/sign-up";
import { AgreementBlock } from "@/screens/AgreementBlock";
import { mergeFavorites, settingsFromServer } from "@/sync/account";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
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
    });
    const reg = sent.find((s) => s.url.endsWith("/auth/register"))!;
    expect(reg.body).not.toHaveProperty("agreement");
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
    });
    const reg = sent.find((s) => s.url.endsWith("/auth/register"))!;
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
    expect(await offline.agreementCheck("en")).toEqual({ doc: null, state: "unknown" });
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
  });
  it("the website's password rule", () => {
    expect(strongPassword("short")).toBe(false);
    expect(strongPassword("Correct horse 1!")).toBe(true);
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
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(
      "Check the boxes to continue.",
      { queue: true },
    );
    checks = { agreement: true, faith: true, guardian: false };
    await r.rerender(ui());
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(onSubmit).toHaveBeenCalled();
    await act(() => new Promise((r) => setTimeout(r, 400))); // the focus move runs
    said.mockRestore();
  });
});
