/**
 * Your details in Profile settings and Delete account, as a member uses them, over a network
 * that answers, does not answer, or answers no (1.4, design D3 and D4): Log out of every device,
 * the name, the password, the email address that is not verified yet, and the deletion.
 *
 * The whole app is drawn, with its real client, session and stores. The Keychain is a map and
 * the network a small server that does what docs/api-v1.md §7 says of these calls: a login's
 * tokens work until it is ended, and an ended login is a 401 for the access token and for the
 * refresh token alike.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import * as Network from "expo-network";
import path from "node:path";
import { AccessibilityInfo, Alert, type AlertButton } from "react-native";

import { resetBootForTests, resetRefreshMe, signIn } from "@/account";
import { getSession } from "@/api";
import { haptics } from "@/feedback/haptics";
import { translate } from "@/i18n";
import { setFarewell } from "@/onboarding/farewell";
import { useGate } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetFavorites, useFavorites } from "@/store/favorites";
import { useJournals } from "@/store/journals";
import { useSettings } from "@/store/settings";
import { stands } from "./support/reader";

const mockKeychain = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (k: string) => mockKeychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockKeychain.set(k, v),
  deleteItemAsync: async (k: string) => void mockKeychain.delete(k),
}));

const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
  language: "en",
  createdAt: "2026-01-01T00:00:00Z",
  photoUrl: null,
};
const t = (key: Parameters<typeof translate>[1]) => translate("en", key);

// --- The server ---------------------------------------------------------------------------

/** What happens to the next request for a path: the server never gets it, or does it and the
 *  answer is lost, or answers no. */
type Trouble =
  "unreachable" | "answer lost" | { status: number; reason?: string; issues?: { path: string }[] };
type Sent = { method: string; path: string; body: unknown; bearer: string | null };

function answer(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  } as unknown as Response;
}

class Server {
  password = "Aa1!aaaaaaaa";
  user: typeof EMMA = { ...EMMA };
  deleted = false;
  /** The logins that work: each is a pair of tokens, "access-n" and "refresh-n". */
  logins = new Set<number>();
  private next = 1;
  sent: Sent[] = [];
  trouble: { when: RegExp; what: Trouble; times: number }[] = [];
  /** Answers wait here until a test lets them go. */
  held: { when: RegExp; release: Promise<void> } | null = null;

  newLogin(): { tokens: Record<string, string>; n: number } {
    const n = this.next++;
    this.logins.add(n);
    const later = (ms: number) => new Date(Date.now() + ms).toISOString();
    return {
      n,
      tokens: {
        accessToken: `access-${n}`,
        accessTokenExpiresAt: later(3_600_000),
        refreshToken: `refresh-${n}`,
        refreshTokenExpiresAt: later(60 * 86_400_000),
      },
    };
  }

  /** The next `times` requests for `when` ("POST /auth/logout-all") meet this trouble. */
  fail(when: RegExp, what: Trouble, times = 1): void {
    this.trouble.push({ when, what, times });
  }
  hold(when: RegExp): () => Promise<void> {
    let go: () => void = () => undefined;
    this.held = { when, release: new Promise<void>((r) => (go = r)) };
    return () =>
      act(async () => {
        this.held = null;
        go();
      });
  }
  count(when: RegExp): number {
    return this.sent.filter((s) => when.test(`${s.method} ${s.path}`)).length;
  }

  readonly fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const path = url.replace(/^https?:\/\/[^/]+\/api\/v1/, "").replace(/\?.*$/, "");
    const method = init.method ?? "GET";
    const name = `${method} ${path}`;
    const bearer = /^Bearer (.*)$/.exec(
      (init.headers as Record<string, string> | undefined)?.Authorization ?? "",
    );
    const request: Sent = {
      method,
      path,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      bearer: bearer?.[1] ?? null,
    };
    this.sent.push(request);
    const bad = this.trouble.find((x) => x.times > 0 && x.when.test(name));
    if (bad) bad.times--;
    if (this.held?.when.test(name)) await this.held.release;
    if (bad?.what === "unreachable") throw new TypeError("Network request failed");
    if (typeof bad?.what === "object") {
      const { status, ...error } = bad.what;
      return answer(status, { error });
    }
    const res = this.handle(name, request);
    if (bad?.what === "answer lost") throw new TypeError("Network request failed");
    return res;
  };

  private handle(name: string, { body, bearer }: Sent): Response {
    const b = (body ?? {}) as Record<string, string>;
    const no = (status: number, reason: string) => answer(status, { error: { reason } });
    if (name === "GET /catalog") return answer(200, {});
    if (name === "POST /auth/refresh") {
      const n = Number(b.refreshToken?.replace("refresh-", ""));
      if (!this.logins.delete(n)) return no(401, "invalid_token");
      return answer(200, { tokens: this.newLogin().tokens });
    }
    if (name === "POST /auth/login") {
      if (this.deleted || b.password !== this.password) return no(401, "invalid_credentials");
      return answer(200, { user: this.user, tokens: this.newLogin().tokens, agreement: null });
    }
    if (!bearer) return no(404, "not_found");
    const login = Number(bearer.replace("access-", ""));
    if (!this.logins.has(login)) return no(401, "invalid_token");
    switch (name) {
      case "GET /me":
        return answer(200, { user: this.user });
      case "PATCH /me":
        this.user = { ...this.user, ...b };
        return answer(200, { user: this.user });
      case "POST /me/password":
        if (b.currentPassword !== this.password) return no(401, "wrong_password");
        this.password = b.newPassword!;
        this.logins = new Set([login]);
        return answer(204);
      case "POST /auth/resend-verification":
        if (this.user.emailVerified) return no(409, "already_verified");
        return answer(200, { sent: true, email: this.user.email });
      case "POST /auth/verify-email":
        if (b.code !== "123456") return no(400, "invalid_code");
        this.user = { ...this.user, emailVerified: true };
        return answer(200, { user: this.user });
      case "POST /auth/logout":
        this.logins.delete(login);
        return answer(204);
      case "POST /auth/logout-all":
        this.logins.clear();
        return answer(204);
      case "DELETE /me":
        if (b.currentPassword !== this.password) return no(401, "wrong_password");
        this.deleted = true;
        this.logins.clear();
        return answer(204);
      default:
        return no(404, "not_found");
    }
  }
}

let server: Server;

// --- The phone ----------------------------------------------------------------------------

const APP = path.join(__dirname, "..", "app");
type NavState = { index?: number; routes: { name: string; state?: NavState }[] };
const rootStack = (r: { getRouterState: () => unknown }) =>
  ((r.getRouterState() as NavState).routes[0]?.state?.routes ?? []).map((x) => x.name);

/** The parts of the page with these ids, in the order the screen reader meets them. */
const order = (ids: RegExp) => screen.getAllByTestId(ids).map((n) => n.props.testID as string);

let heard: string[] = [];
/** What has been said, with what waits a tick for a move that may come with it (voice.ts). */
const said = () => {
  jest.advanceTimersByTime(1);
  return heard.filter((h) => h.startsWith("said:")).map((h) => h.slice(5));
};
const landedOn = () => heard.filter((h) => h.startsWith("focus:")).at(-1);
let felt: string[] = [];
let alert: jest.SpyInstance;
const settle = (ms = 800) => act(async () => jest.advanceTimersByTime(ms));
const online = (connected: boolean) =>
  jest
    .spyOn(Network, "getNetworkStateAsync")
    .mockResolvedValue({ isConnected: connected, isInternetReachable: connected } as never);

// Whole journeys through the app: more than the default 5 s on a busy machine.
jest.setTimeout(30_000);

beforeEach(async () => {
  heard = [];
  felt = [];
  server = new Server();
  global.fetch = server.fetch as never;
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type === "focus" && id) heard.push(`focus:${id}`);
  });
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation((text) => void heard.push(`said:${text}`));
  for (const kind of ["success", "warning", "error", "light"] as const) {
    jest.spyOn(haptics, kind).mockImplementation(() => void felt.push(kind));
  }
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  online(true);
});
afterEach(async () => {
  await act(async () => {
    await getSession().signOut();
    useAccount.getState().clear();
    useAccount.getState().setPrevious(null);
    forgetFavorites();
    setFarewell(null);
  });
  jest.restoreAllMocks();
});

/** Emma has logged in on this phone and opened Profile, then its rows one after another. */
async function openApp(rows: string[], member: Partial<typeof EMMA> = {}) {
  server.user = { ...EMMA, ...member };
  await act(async () => {
    useSettings.setState({ locale: "en", onboardingDone: true });
    await signIn(EMMA.email, server.password);
    useFavorites.setState({
      items: [
        { id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary", savedAt: "2026-12-01" },
      ] as never,
      pending: [],
      synced: ["prayer/hail-mary"],
    } as never);
    useJournals.getState().claim(EMMA.id);
    useJournals
      .getState()
      .setDraft("new", { title: "Advent", body: "Private", date: "2026-12-12", opened: null });
    useGate.setState({ resolved: false, entered: false, tabsMounted: false });
    resetBootForTests();
    resetRefreshMe();
  });
  const r = await renderRouter(APP, { initialUrl: "/profile" });
  await screen.findByTestId("profile-name");
  await settle();
  for (const row of rows) {
    await fireEvent.press(await screen.findByTestId(row));
    await settle();
  }
  heard = [];
  felt = [];
  server.sent = [];
  return { r };
}

/** The question on screen, answered with its red button. */
async function answerYes() {
  const buttons = alert.mock.calls.at(-1)![2] as AlertButton[];
  await act(async () => buttons[1]!.onPress?.());
}

/** The landing alone, with its line drawn, and said once. */
async function landingSays(
  r: { getPathname: () => string; getRouterState: () => unknown },
  key: Parameters<typeof translate>[1],
) {
  await waitFor(() => expect(r.getPathname()).toBe("/landing"));
  expect(rootStack(r)).toEqual(["landing"]);
  expect((await screen.findByTestId("landing-farewell")).props.children).toBe(t(key));
  // Her unsaved entry waits on the phone's shelf for her, and the landing says so, but not once the
  // account is deleted: then nothing of it is left (src/account/shelf.ts).
  const stays = !key.startsWith("account.deleted");
  expect(screen.queryByTestId("landing-farewell-stays") !== null).toBe(stays);
  const whole = stays ? `${t(key)} ${t("account.staysHere")}` : t(key);
  await settle(1500);
  expect(said().filter((s) => s.startsWith(t(key)))).toEqual([whole]);
  expect(useAccount.getState().user).toBeNull();
  expect(mockKeychain.has("vf.tokens")).toBe(false);
  // The member's private words went with the login.
  expect(useJournals.getState().drafts).toEqual({});
}

// ------------------------------------------------------------------------------------------

describe("Log out of every device", () => {
  const LOGOUT_ALL = /^POST \/auth\/logout-all$/;
  const BACK_ON_THE_ROW_MS = 750;
  const row = () => screen.getByTestId("log-out-everywhere-row");
  const problem = () => screen.queryByTestId("log-out-everywhere-error");
  /**
   * Pressed and answered Yes; then the screen reader is back on the row from the question, and
   * what came meanwhile has been said.
   */
  async function press() {
    await fireEvent.press(row());
    await answerYes();
    await settle(BACK_ON_THE_ROW_MS);
    await settle(20);
  }
  /** Still logged in, the row as it was, the reason under it and said once, felt as an error. */
  async function refusedWith(text: string) {
    expect(within(problem()!).getByText(text)).toBeTruthy();
    expect(said().filter((s) => s === text)).toHaveLength(1);
    expect(felt.at(-1)).toBe("error");
    expect(row()).toBeEnabled();
    expect(stands(row()).busy).toBeFalsy();
    expect(useAccount.getState().user?.id).toBe("u1");
    expect(mockKeychain.has("vf.tokens")).toBe(true);
  }

  it("asks first, in the website's words; asking and Cancel send nothing; pressed twice it asks once", async () => {
    await openApp(["profile-settings"]);
    expect(row().props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "Log out of every device",
    });
    await fireEvent.press(row());
    await fireEvent.press(row());
    expect(alert).toHaveBeenCalledTimes(1);
    expect(felt).toEqual(["warning"]);
    const [title, body, buttons] = alert.mock.calls[0] as [string, string, AlertButton[]];
    expect(title).toBe("Log out of every device?");
    expect(body).toBe(
      "This ends every login to your account at once: on this device, in the Via Fidei app on any other device, and in every browser. Nothing you saved is deleted. To log in again, you will need your email address and password.",
    );
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Log out of every device", "destructive"],
    ]);
    await act(async () => buttons[0]!.onPress?.());
    expect(server.count(LOGOUT_ALL)).toBe(0);
    expect(useAccount.getState().user?.id).toBe("u1");
    // Cancelled, it can be asked again at once.
    await fireEvent.press(row());
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it("ends every login, this phone's too: busy meanwhile, then the landing says so; logging in works", async () => {
    const { r } = await openApp(["profile-settings"]);
    const other = server.newLogin().n;
    const release = server.hold(LOGOUT_ALL);
    await fireEvent.press(row());
    await answerYes();
    // Asked at once; the words wait until the screen reader is back on the row.
    expect(server.count(LOGOUT_ALL)).toBe(1);
    expect(stands(row())).toMatchObject({ busy: true });
    expect(row()).toBeDisabled();
    expect(
      screen.getByTestId("log-out-everywhere-row-busy", { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(said()).toEqual([]);
    await settle(BACK_ON_THE_ROW_MS);
    expect(said()).toEqual(["Logging you out of every device…"]);
    // Pressed again while it is on its way: nothing more is asked or sent.
    await fireEvent.press(row());
    expect(alert).toHaveBeenCalledTimes(1);
    expect(useAccount.getState().user?.id).toBe("u1");
    await release();
    await landingSays(r, "account.everywhere.done");
    expect(server.count(LOGOUT_ALL)).toBe(1);
    expect(server.sent.find((s) => LOGOUT_ALL.test(`${s.method} ${s.path}`))).toMatchObject({
      bearer: "access-1",
      body: undefined,
    });
    expect(server.logins.has(other)).toBe(false);
    expect(server.logins.size).toBe(0);
    expect(felt).toEqual(["warning", "success"]);
    // Favorites stay, as logging out says everywhere else.
    expect(useFavorites.getState().items).toHaveLength(1);
    // In again: the line goes with the next login.
    await fireEvent.press(screen.getByTestId("landing-login"));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
    await fireEvent.changeText(await screen.findByTestId("sign-in-email"), EMMA.email);
    await fireEvent.changeText(screen.getByTestId("sign-in-password"), "Aa1!aaaaaaaa");
    await act(async () => fireEvent.press(screen.getByTestId("sign-in-submit")));
    await waitFor(() => expect(useAccount.getState().user?.id).toBe("u1"));
    expect(screen.queryByTestId("landing-farewell", { includeHiddenElements: true })).toBeNull();
  });

  it("offline: says that it needs the internet, sends nothing and changes nothing; online again it works", async () => {
    const { r } = await openApp(["profile-settings"]);
    online(false);
    await fireEvent.press(row());
    await answerYes();
    // Known at once, and said when the screen reader is back on the row: earlier is cut off.
    expect([problem(), said()]).toEqual([null, []]);
    await settle(BACK_ON_THE_ROW_MS);
    await settle(20);
    expect(said()).toHaveLength(1);
    await refusedWith(
      "You're offline. Logging out of every device needs the internet, so nothing was changed. Connect to the internet and try again.",
    );
    expect(server.count(LOGOUT_ALL)).toBe(0);
    // The reason is the next thing after the row for the screen reader.
    const ids = screen
      .getAllByTestId(/^log-out-everywhere-(row|error)$/)
      .map((n) => n.props.testID as string);
    expect(ids).toEqual(["log-out-everywhere-row", "log-out-everywhere-error"]);
    // The same again is said again.
    heard = [];
    await press();
    expect(said()).toHaveLength(1);
    online(true);
    await press();
    await landingSays(r, "account.everywhere.done");
  });

  it("the login could not be renewed first (an hour after the last use): nothing was sent, and it says so", async () => {
    await openApp(["profile-settings"]);
    const { tokens } = server.newLogin();
    await act(async () =>
      getSession().save({
        ...tokens,
        // Well past: the session keeps the clock of the test that first used it.
        accessTokenExpiresAt: new Date(Date.now() - 3_600_000).toISOString(),
      } as never),
    );
    // Every try, the background sync's too.
    server.fail(/^POST \/auth\/refresh$/, "unreachable", Infinity);
    await press();
    // Round 4: no answer came to renew the login while the phone is online: Via Fidei is not
    // answering, and nothing was changed (never "You're offline").
    await refusedWith(t("noAnswer.nothingChanged"));
    expect(server.count(LOGOUT_ALL)).toBe(0);
  });

  it("no answer: it may have worked; tried again, the login is found ended, and the landing says it was done", async () => {
    const { r } = await openApp(["profile-settings"]);
    server.fail(LOGOUT_ALL, "answer lost");
    await press();
    // Round 4, round 2: the phone is online, so Via Fidei is not answering; never "Check your
    // connection" (that only while the phone is offline: r4-network-words.test.ts).
    await refusedWith(
      "Via Fidei isn't answering right now, so your devices may still be logged in. Please try again in a little while.",
    );
    await press();
    await landingSays(r, "account.everywhere.done");
    expect(felt.at(-1)).toBe("success");
  });

  it("no answer, and the app itself finds the login ended before it is tried again: the same line", async () => {
    const { r } = await openApp(["profile-settings"]);
    server.fail(LOGOUT_ALL, "answer lost");
    await press();
    expect(problem()).toBeTruthy();
    await act(async () => resetRefreshMe());
    // Back to Profile, which asks who the member is now.
    await fireEvent.press(
      within(screen.getByTestId("screen-profile-settings")).getByTestId("header-back"),
    );
    await landingSays(r, "account.everywhere.done");
  });

  it("no answer because it never arrived: the login stands, and a later end is not mistaken for it", async () => {
    const { r } = await openApp(["profile-settings"]);
    server.fail(LOGOUT_ALL, "unreachable");
    await press();
    await refusedWith(t("noAnswer.everywhere"));
    // The app hears from the server in this login: it had not been ended.
    await act(async () => resetRefreshMe());
    await fireEvent.press(
      within(screen.getByTestId("screen-profile-settings")).getByTestId("header-back"),
    );
    await waitFor(() => expect(server.count(/^GET \/me$/)).toBeGreaterThan(0));
    await settle();
    server.logins.clear();
    await fireEvent.press(screen.getByTestId("profile-settings"));
    await settle();
    await press();
    await landingSays(r, "account.everywhere.ended");
  });

  it.each([
    [
      "the server is in trouble",
      { status: 503 },
      "There was a problem on our side, so your devices may still be logged in. Wait a moment, then try again.",
    ],
    [
      "too many tries",
      { status: 429 },
      "Too many attempts. Please wait a few minutes, then try again.",
    ],
  ] as const)("%s: said, asked once, still logged in", async (_name, trouble, text) => {
    await openApp(["profile-settings"]);
    server.fail(LOGOUT_ALL, trouble);
    await press();
    await refusedWith(text);
    expect(server.count(LOGOUT_ALL)).toBe(1);
  });

  it("the page was left while it was on its way, and it was refused: said, once the page in front has the cursor", async () => {
    const { r } = await openApp(["profile-settings"]);
    server.fail(LOGOUT_ALL, { status: 503 });
    const release = server.hold(LOGOUT_ALL);
    await press();
    heard = [];
    await fireEvent.press(
      within(screen.getByTestId("screen-profile-settings")).getByTestId("header-back"),
    );
    await release();
    await settle(900);
    expect(r.getPathname()).toBe("/profile");
    expect(heard).toEqual(["focus:profile-settings", `said:${t("account.everywhere.failed")}`]);
  });

  it("the login here had already ended: the landing says that the other devices were not logged out", async () => {
    const { r } = await openApp(["profile-settings"]);
    server.logins.clear();
    const other = server.newLogin().n;
    await press();
    await landingSays(r, "account.everywhere.ended");
    expect(felt).toEqual(["warning", "error"]);
    expect(server.logins.has(other)).toBe(true);
  });

  it("refused as if the login were over, though it was just renewed: a refusal, and still logged in", async () => {
    await openApp(["profile-settings"]);
    server.fail(LOGOUT_ALL, { status: 401, reason: "invalid_token" }, 2);
    await press();
    await refusedWith(t("account.everywhere.failed"));
    expect(server.count(/^POST \/auth\/refresh$/)).toBe(1);
    expect(server.logins.size).toBe(1);
  });

  it("works while a new version of the terms waits", async () => {
    const { r } = await openApp(["profile-settings"]);
    await act(async () => useAccount.getState().setAgreementRequired(true));
    await press();
    await landingSays(r, "account.everywhere.done");
  });

  it("Back was pressed while it was on its way: what stopped it is said, and nothing else moves", async () => {
    const { r } = await openApp(["profile-settings"]);
    server.fail(LOGOUT_ALL, { status: 503 });
    const release = server.hold(LOGOUT_ALL);
    await press();
    await fireEvent.press(
      within(screen.getByTestId("screen-profile-settings")).getByTestId("header-back"),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    await release();
    await waitFor(() => expect(said()).toContain(t("account.everywhere.failed")));
    expect(r.getPathname()).toBe("/profile");
    expect(useAccount.getState().user?.id).toBe("u1");
  });
});

describe("Delete account", () => {
  const DELETE = /^DELETE \/me$/;
  const rows = ["profile-account", "account-delete"];
  const submit = () => fireEvent.press(screen.getByTestId("delete-submit"));
  async function openDelete() {
    const opened = await openApp([rows[0]!]);
    await fireEvent.press(await screen.findByTestId(rows[1]!));
    await answerYes();
    await waitFor(() => expect(opened.r.getPathname()).toBe("/profile/account/delete"));
    await settle();
    heard = [];
    felt = [];
    return opened;
  }
  const type = (text: string) => fireEvent.changeText(screen.getByTestId("delete-password"), text);

  it("pressed twice it is asked once; the page stays as it is, busy, until the landing says it", async () => {
    const { r } = await openDelete();
    await type("Aa1!aaaaaaaa");
    const release = server.hold(DELETE);
    const button = screen.getByTestId("delete-submit");
    await act(async () => {
      // The same press twice, before the page is drawn again, and the keyboard's Go.
      void button.props.onClick?.({ nativeEvent: {} });
      screen.getByTestId("delete-password").props.onSubmitEditing?.({ nativeEvent: {} });
      screen.getByTestId("delete-password").props.onSubmitEditing?.({ nativeEvent: {} });
    });
    await submit();
    expect(server.count(DELETE)).toBe(1);
    expect(said()).toEqual(["Deleting…"]);
    // Asked: it can no longer be kept from here.
    expect(screen.getByTestId("delete-keep")).toBeDisabled();
    await fireEvent.press(screen.getByTestId("delete-keep"));
    expect(r.getPathname()).toBe("/profile/account/delete");
    await release();
    await landingSays(r, "account.deleted");
    expect(felt).toEqual(["success"]);
    expect(useFavorites.getState().items).toEqual([]);
    expect(useAccount.getState().previous).toBeNull();
  });

  it("a password longer than any account's is never cut, nor sent: the field says so", async () => {
    await openDelete();
    const field = () => screen.getByTestId("delete-password").props;
    expect(field().maxLength).toBeUndefined();
    await type("x".repeat(257));
    await submit();
    await settle(100);
    expect(server.count(DELETE)).toBe(0);
    expect(field().accessibilityLabel).toBe(
      `Type your password to confirm, ${translate("en", "error.tooLong", { count: 257, max: 256 })}`,
    );
    expect(landedOn()).toBe("focus:delete-password");
    expect(said()).toEqual([]);
  });

  it("no answer: the password stays typed; tried again, the login is found ended: most likely deleted, and how to make sure", async () => {
    const { r } = await openDelete();
    await type("Aa1!aaaaaaaa");
    server.fail(DELETE, "answer lost");
    await submit();
    expect(
      within(await screen.findByTestId("delete-error")).getByText(t("noAnswer.tryAgain")),
    ).toBeTruthy();
    await settle(20);
    expect(said()).toEqual(["Deleting…", t("noAnswer.tryAgain")]);
    expect(screen.getByTestId("delete-password").props.value).toBe("Aa1!aaaaaaaa");
    expect(useAccount.getState().user?.id).toBe("u1");
    expect(useFavorites.getState().items).toHaveLength(1);
    await submit();
    await landingSays(r, "account.deletedLikely");
    expect(felt.at(-1)).toBe("success");
    // What the page said goes, goes.
    expect(useFavorites.getState().items).toEqual([]);
  });

  it("no answer, and the app itself finds the login ended: the same", async () => {
    const { r } = await openDelete();
    await type("Aa1!aaaaaaaa");
    server.fail(DELETE, "answer lost");
    await submit();
    await act(async () => resetRefreshMe());
    for (const page of ["screen-delete-account", "screen-profile-account"]) {
      await fireEvent.press(within(screen.getByTestId(page)).getByTestId("header-back"));
      await settle();
    }
    await landingSays(r, "account.deletedLikely");
    expect(useFavorites.getState().items).toEqual([]);
  });

  it("the login here had already ended: not deleted, and nothing that says it was", async () => {
    const { r } = await openDelete();
    server.logins.clear();
    await type("Aa1!aaaaaaaa");
    await submit();
    await landingSays(r, "account.notDeleted");
    expect(server.deleted).toBe(false);
    expect(felt).toEqual(["error"]);
    expect(useFavorites.getState().items).toHaveLength(1);
  });

  it("refused as if the login were over, though it was just renewed: nothing is deleted here", async () => {
    const { r } = await openDelete();
    await type("Aa1!aaaaaaaa");
    server.fail(DELETE, { status: 401, reason: "invalid_token" }, 2);
    await submit();
    expect(await screen.findByTestId("delete-error")).toBeTruthy();
    await settle(20);
    expect(said()).toEqual(["Deleting…", t("site:auth.error.generic")]);
    expect(r.getPathname()).toBe("/profile/account/delete");
    expect(useAccount.getState().user?.id).toBe("u1");
    expect(mockKeychain.has("vf.tokens")).toBe(true);
    expect(useFavorites.getState().items).toHaveLength(1);
    await submit();
    await landingSays(r, "account.deleted");
  });

  it("too many tries, and a wrong password: said once, still here, and it can be tried again", async () => {
    const { r } = await openDelete();
    await type("Aa1!aaaaaaaa");
    server.fail(DELETE, { status: 429 });
    await submit();
    expect(await screen.findByTestId("delete-error")).toBeTruthy();
    // Directly above the button that was pressed.
    expect(order(/^delete-(body|password|error|submit)$/)).toEqual([
      "delete-body",
      "delete-password",
      "delete-error",
      "delete-submit",
    ]);
    await settle(20);
    expect(said()).toEqual(["Deleting…", t("site:account.rateLimited")]);
    await type("wrong one");
    await submit();
    await settle(100);
    expect(screen.queryByTestId("delete-error")).toBeNull();
    expect(screen.getByTestId("delete-password").props).toMatchObject({
      value: "",
      accessibilityLabel: `Type your password to confirm, ${t("site:account.delete.wrongPassword")}`,
    });
    expect(landedOn()).toBe("focus:delete-password");
    await type("Aa1!aaaaaaaa");
    await submit();
    await landingSays(r, "account.deleted");
  });

  it("Back was pressed while it was on its way, and it was refused: said, and nothing else moves", async () => {
    const { r } = await openDelete();
    await type("wrong one");
    const release = server.hold(DELETE);
    await submit();
    await settle(20);
    await fireEvent.press(
      within(screen.getByTestId("screen-delete-account")).getByTestId("header-back"),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/profile/account"));
    heard = [];
    await release();
    await settle(900);
    // Once the page in front has the cursor.
    expect(heard).toEqual([
      "focus:account-delete",
      `said:${t("site:account.delete.wrongPassword")}`,
    ]);
    expect(r.getPathname()).toBe("/profile/account");
    expect(useAccount.getState().user?.id).toBe("u1");
  });
});

describe("the email address is not verified yet", () => {
  const RESEND = /^POST \/auth\/resend-verification$/;
  const VERIFY = /^POST \/auth\/verify-email$/;
  const open = (...rows: string[]) =>
    openApp(["profile-settings", ...rows], { emailVerified: false });
  const resend = () => fireEvent.press(screen.getByTestId("account-verify-resend"));
  const emailRow = () => screen.getByTestId("email-row").props.accessibilityLabel as string;

  it("Resend: one email however often it is pressed; where it went is written there and said", async () => {
    await open();
    const release = server.hold(RESEND);
    const button = screen.getByTestId("account-verify-resend");
    await act(async () => {
      // The same press twice, before the page is drawn again.
      void button.props.onClick?.({ nativeEvent: {} });
      void button.props.onClick?.({ nativeEvent: {} });
    });
    await resend();
    expect(server.count(RESEND)).toBe(1);
    await release();
    const sent = "We have sent a new verification email to emma.dawson@example.com.";
    expect(within(screen.getByTestId("account-unverified")).getByText(sent)).toBeTruthy();
    expect(said()).toEqual([sent]);
  });

  it.each([["account-verify-email"], ["email-row"]])(
    "the code, opened by %s: the notice goes, the row says Verified, and Continue goes back to the page",
    async (row) => {
      const { r } = await open(row);
      expect(r.getPathname()).toBe("/profile/settings/email");
      await fireEvent.changeText(screen.getByTestId("verify-code"), "123 456");
      const field = screen.getByTestId("verify-code");
      await act(async () => {
        field.props.onSubmitEditing?.({ nativeEvent: {} });
        field.props.onSubmitEditing?.({ nativeEvent: {} });
      });
      expect(server.count(VERIFY)).toBe(1);
      await settle();
      expect(screen.getByTestId("verify-done").props.accessibilityLabel).toBe(
        "Your email is verified. Thank you!",
      );
      expect(landedOn()).toBe("focus:verify-done");
      await fireEvent.press(screen.getByTestId("verify-continue"));
      await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
      await settle();
      expect(screen.queryByTestId("profile-notices")).toBeNull();
      expect(emailRow()).toBe("Email, emma.dawson@example.com, Verified");
      // What was pressed is gone, or opens nothing any more: the cursor is on the heading.
      expect(landedOn()).toBe("focus:screen-title");
    },
  );

  it("verified meanwhile on the website, and Resend pressed: said, the notice goes, the cursor is on the heading", async () => {
    await open();
    server.user = { ...server.user, emailVerified: true };
    await resend();
    expect(screen.queryByTestId("profile-notices")).toBeNull();
    expect(emailRow()).toBe("Email, emma.dawson@example.com, Verified");
    await settle(1000);
    expect(heard).toEqual(["focus:screen-title", "said:Your email is already verified."]);
  });

  it("offline: said, written under the buttons, and it can be pressed again", async () => {
    await open();
    server.fail(RESEND, "unreachable");
    await resend();
    expect(screen.getByTestId("account-verify-resend-error")).toHaveTextContent(
      t("noAnswer.tryAgain"),
    );
    expect(said()).toEqual([t("noAnswer.tryAgain")]);
    await resend();
    expect(screen.queryByTestId("account-verify-resend-error")).toBeNull();
    expect(screen.getByTestId("account-verify-resend-sent")).toBeTruthy();
  });

  it.each([
    ["Resend", [], () => resend()],
    [
      "the code",
      ["account-verify-email"],
      async () => {
        await fireEvent.changeText(screen.getByTestId("verify-code"), "123456");
        await fireEvent.press(screen.getByTestId("verify-submit"));
      },
    ],
  ] as const)("%s finds the login ended: the landing says it, once", async (_what, rows, send) => {
    const { r } = await open(...rows);
    server.logins.clear();
    await send();
    await landingSays(r, "account.loginEnded");
    expect(said()).toEqual([`${t("account.loginEnded")} ${t("account.staysHere")}`]);
  });
});

/** What this page or button asks of the server, refused though the login was just renewed. */
describe("a refusal that looks like an ended login, while this phone is still logged in", () => {
  it.each([
    [
      "Resend",
      [],
      /^POST \/auth\/resend-verification$/,
      () => fireEvent.press(screen.getByTestId("account-verify-resend")),
    ],
    [
      "the code",
      ["account-verify-email"],
      /^POST \/auth\/verify-email$/,
      async () => {
        await fireEvent.changeText(screen.getByTestId("verify-code"), "123456");
        await fireEvent.press(screen.getByTestId("verify-submit"));
      },
    ],
    [
      "the name",
      ["name-row"],
      /^PATCH \/me$/,
      () => fireEvent.press(screen.getByTestId("name-save")),
    ],
  ] as const)(
    "%s: never silent, once, and nobody is logged out",
    async (_what, rows, when, send) => {
      const { r } = await openApp(["profile-settings", ...rows], { emailVerified: false });
      const where = r.getPathname();
      server.fail(when, { status: 401, reason: "invalid_token" }, 2);
      await send();
      await settle();
      expect(server.count(when)).toBe(2);
      expect(said()).toHaveLength(1);
      expect(r.getPathname()).toBe(where);
      expect(useAccount.getState().user?.id).toBe("u1");
      expect(mockKeychain.has("vf.tokens")).toBe(true);
    },
  );
});

describe("Name and Change password", () => {
  const SAVE = /^PATCH \/me$/;
  const CHANGE = /^POST \/me\/password$/;
  const openName = () => openApp(["profile-settings", "name-row"]);
  async function openPassword() {
    const opened = await openApp(["profile-settings", "password-row"]);
    await fireEvent.changeText(screen.getByTestId("password-current"), "Aa1!aaaaaaaa");
    await fireEvent.changeText(screen.getByTestId("password-new"), "Bb2!bbbbbbbb");
    await fireEvent.changeText(screen.getByTestId("password-again"), "Bb2!bbbbbbbb");
    return opened;
  }
  const back = (page: string) =>
    fireEvent.press(within(screen.getByTestId(page)).getByTestId("header-back"));

  it("pressed twice, a name is saved once and the page goes back once", async () => {
    const { r } = await openName();
    await fireEvent.changeText(screen.getByTestId("name-first"), "Anna");
    const release = server.hold(SAVE);
    const field = screen.getByTestId("name-last");
    await act(async () => {
      field.props.onSubmitEditing?.({ nativeEvent: {} });
      field.props.onSubmitEditing?.({ nativeEvent: {} });
    });
    await fireEvent.press(screen.getByTestId("name-save"));
    expect(server.count(SAVE)).toBe(1);
    await release();
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
    await settle(900);
    expect(r.getPathname()).toBe("/profile/settings");
    expect(screen.getByTestId("name-row").props.accessibilityLabel).toBe("Name, Anna Dawson");
    expect(said()).toEqual(["Saved"]);
  });

  it("Back was pressed while the name was on its way: saved and said, and the page open now stays", async () => {
    const { r } = await openName();
    await fireEvent.changeText(screen.getByTestId("name-first"), "Anna");
    const release = server.hold(SAVE);
    await fireEvent.press(screen.getByTestId("name-save"));
    await back("screen-name");
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
    await release();
    await settle(900);
    expect(r.getPathname()).toBe("/profile/settings");
    expect(said()).toEqual(["Saved"]);
    expect(useAccount.getState().user?.firstName).toBe("Anna");
  });

  it("Back was pressed and the name was refused: said, once the page in front has the cursor", async () => {
    const { r } = await openName();
    await fireEvent.changeText(screen.getByTestId("name-first"), "Test");
    server.fail(SAVE, { status: 422, reason: "placeholder_name" });
    const release = server.hold(SAVE);
    await fireEvent.press(screen.getByTestId("name-save"));
    await back("screen-name");
    await release();
    await settle(900);
    expect(r.getPathname()).toBe("/profile/settings");
    expect(heard).toEqual(["focus:name-row", `said:${t("account.error.placeholderName")}`]);
  });

  it("Back was pressed and the password was refused: the same", async () => {
    const { r } = await openPassword();
    server.fail(CHANGE, { status: 403, reason: "wrong_password" });
    const release = server.hold(CHANGE);
    await fireEvent.press(screen.getByTestId("password-submit"));
    await back("screen-password");
    await release();
    await settle(900);
    expect(r.getPathname()).toBe("/profile/settings");
    expect(heard).toEqual([
      "focus:password-row",
      `said:${t("site:account.password.wrongCurrent")}`,
    ]);
  });

  it("what stops the save stands directly above the button, under what was typed", async () => {
    await openName();
    server.fail(SAVE, "unreachable");
    await fireEvent.press(screen.getByTestId("name-save"));
    await settle(100);
    expect(within(screen.getByTestId("name-error")).getByText(t("noAnswer.tryAgain"))).toBeTruthy();
    expect(order(/^name-(first|last|error|save)$/)).toEqual([
      "name-first",
      "name-last",
      "name-error",
      "name-save",
    ]);
  });

  /** 1.5: the sentence of an account change that could not go: nothing was changed. */
  const nothingChanged = () => {
    const words = t("offline.changesNeedInternet");
    expect(words).toBe(
      "You're offline. This change needs the internet, so nothing was changed. Connect to the internet and try again.",
    );
    return words;
  };

  it("1.5, offline: a name is not sent, the page says that nothing was changed, and online again it goes", async () => {
    const words = nothingChanged();
    const { r } = await openName();
    await fireEvent.changeText(screen.getByTestId("name-first"), "Anna");
    online(false);
    heard = [];
    await fireEvent.press(screen.getByTestId("name-save"));
    await settle(900);
    await settle(20);
    expect(within(screen.getByTestId("name-error")).getByText(words)).toBeTruthy();
    expect(said()).toEqual([words]);
    expect(server.count(SAVE)).toBe(0);
    expect(useAccount.getState().user?.firstName).not.toBe("Anna");
    // What was typed stays, and online again it goes.
    expect(screen.getByTestId("name-first").props.value).toBe("Anna");
    online(true);
    await fireEvent.press(screen.getByTestId("name-save"));
    await settle(900);
    expect(server.count(SAVE)).toBe(1);
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
  });

  it("1.5, offline: a new password is not sent, and the page says that nothing was changed", async () => {
    const words = nothingChanged();
    await openPassword();
    online(false);
    heard = [];
    await fireEvent.press(screen.getByTestId("password-submit"));
    await settle(900);
    await settle(20);
    expect(within(screen.getByTestId("password-error")).getByText(words)).toBeTruthy();
    expect(said()).toEqual([words]);
    expect(server.count(CHANGE)).toBe(0);
  });

  it.each([
    ["name-first", "first"],
    ["name-last", "last"],
  ])("%s longer than the server takes is never cut: the field says by how much", async (id) => {
    const { r } = await openName();
    const long = "e".repeat(81);
    await fireEvent.changeText(screen.getByTestId(id), long);
    expect(screen.getByTestId(id).props.maxLength).toBeUndefined();
    await fireEvent.press(screen.getByTestId("name-save"));
    await settle(100);
    expect(server.count(SAVE)).toBe(0);
    expect(screen.getByTestId(id).props).toMatchObject({
      value: long,
      accessibilityLabel: expect.stringContaining(
        translate("en", "error.tooLong", { count: 81, max: 80 }),
      ),
    });
    expect(landedOn()).toBe(`focus:${id}`);
    expect(said()).toEqual([]);
    await fireEvent.changeText(screen.getByTestId(id), long.slice(1));
    await fireEvent.press(screen.getByTestId("name-save"));
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
  });

  it("a last name the server cannot keep (400) goes to that field, not above the button", async () => {
    await openName();
    server.fail(SAVE, { status: 400, issues: [{ path: "lastName" }] });
    await fireEvent.press(screen.getByTestId("name-save"));
    await settle(100);
    expect(screen.getByTestId("name-last").props.accessibilityLabel).toContain(
      t("account.error.placeholderName"),
    );
    expect(landedOn()).toBe("focus:name-last");
    expect(said()).toEqual([]);
    expect(screen.queryByTestId("name-error")).toBeNull();
  });

  it("another tab was opened while it was on its way: what stopped it is written on the page and said once", async () => {
    const { r } = await openName();
    await fireEvent.changeText(screen.getByTestId("name-first"), "Anna");
    server.fail(SAVE, "unreachable");
    const release = server.hold(SAVE);
    await fireEvent.press(screen.getByTestId("name-save"));
    await act(async () => router.navigate("/" as never));
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    await settle();
    heard = [];
    await release();
    await settle(900);
    expect(r.getPathname()).toBe("/");
    expect(said()).toEqual([t("noAnswer.tryAgain")]);
    // Back in Profile, the page is as it was left: the name typed, and the reason under it.
    await act(async () => router.navigate("/profile/settings/name" as never));
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings/name"));
    expect(within(screen.getByTestId("name-error")).getByText(t("noAnswer.tryAgain"))).toBeTruthy();
    expect(screen.getByTestId("name-first").props.value).toBe("Anna");
  });

  it("another tab was opened while it was on its way, and it is saved: said, and the tab stays", async () => {
    const { r } = await openName();
    await fireEvent.changeText(screen.getByTestId("name-first"), "Anna");
    const release = server.hold(SAVE);
    await fireEvent.press(screen.getByTestId("name-save"));
    await act(async () => router.navigate("/" as never));
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    await settle();
    heard = [];
    await release();
    await settle(900);
    expect(r.getPathname()).toBe("/");
    expect(said()).toEqual(["Saved"]);
    expect(useAccount.getState().user?.firstName).toBe("Anna");
  });

  it("offline: the typed name stays, and saving again works", async () => {
    const { r } = await openName();
    await fireEvent.changeText(screen.getByTestId("name-first"), "Anna");
    server.fail(SAVE, "unreachable");
    await fireEvent.press(screen.getByTestId("name-save"));
    await settle(100);
    expect(said()).toEqual([t("noAnswer.tryAgain")]);
    expect(screen.getByTestId("name-first").props.value).toBe("Anna");
    await fireEvent.press(screen.getByTestId("name-save"));
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
  });

  it("the login ended meanwhile: the landing says it, the page nothing", async () => {
    const { r } = await openName();
    await fireEvent.changeText(screen.getByTestId("name-first"), "Anna");
    server.logins.clear();
    await fireEvent.press(screen.getByTestId("name-save"));
    await landingSays(r, "account.loginEnded");
    expect(said()).toEqual([`${t("account.loginEnded")} ${t("account.staysHere")}`]);
  });

  it("pressed twice, a password is changed once: the second would be refused for the old one", async () => {
    const { r } = await openPassword();
    const release = server.hold(CHANGE);
    const field = screen.getByTestId("password-again");
    await act(async () => {
      field.props.onSubmitEditing?.({ nativeEvent: {} });
      field.props.onSubmitEditing?.({ nativeEvent: {} });
    });
    expect(server.count(CHANGE)).toBe(1);
    await release();
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
    await settle(900);
    expect(said()).toEqual([t("site:account.password.changed")]);
    expect(server.password).toBe("Bb2!bbbbbbbb");
  });

  it("a password's answer was lost: refused for the old one, it says that the new one may be in force", async () => {
    await openPassword();
    server.fail(CHANGE, "answer lost");
    await fireEvent.press(screen.getByTestId("password-submit"));
    await settle(100);
    expect(said()).toEqual([t("noAnswer.tryAgain")]);
    // Nothing typed is lost.
    expect(screen.getByTestId("password-new").props.value).toBe("Bb2!bbbbbbbb");
    await fireEvent.press(screen.getByTestId("password-submit"));
    await settle(100);
    const field = screen.getByTestId("password-current");
    expect(field.props.accessibilityLabel).toContain(
      "That is not your current password. No answer came back to your last try, so it may have worked: your new password may already be in use.",
    );
    expect(landedOn()).toBe("focus:password-current");
  });

  it("what stops the change stands directly above the button, under what was typed", async () => {
    await openPassword();
    server.fail(CHANGE, "unreachable");
    await fireEvent.press(screen.getByTestId("password-submit"));
    await settle(100);
    expect(
      within(screen.getByTestId("password-error")).getByText(t("noAnswer.tryAgain")),
    ).toBeTruthy();
    expect(order(/^password-(current|new|again|error|submit)$/)).toEqual([
      "password-current",
      "password-new",
      "password-again",
      "password-error",
      "password-submit",
    ]);
  });

  it("a password of 256 characters is changed and is the one that works after; 257 are never cut", async () => {
    const { r } = await openPassword();
    const long = "Aa1!".padEnd(257, "x");
    const both = async (text: string) => {
      await fireEvent.changeText(screen.getByTestId("password-new"), text);
      await fireEvent.changeText(screen.getByTestId("password-again"), text);
    };
    for (const id of ["password-current", "password-new", "password-again"]) {
      expect(screen.getByTestId(id).props.maxLength).toBeUndefined();
    }
    await both(long);
    await fireEvent.press(screen.getByTestId("password-submit"));
    await settle(100);
    expect(server.count(CHANGE)).toBe(0);
    expect(screen.getByTestId("password-new").props).toMatchObject({
      value: long,
      accessibilityLabel: expect.stringContaining(
        translate("en", "error.tooLong", { count: 257, max: 256 }),
      ),
    });
    expect(landedOn()).toBe("focus:password-new");
    await both(long.slice(0, 256));
    await fireEvent.press(screen.getByTestId("password-submit"));
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
    expect(server.password).toBe(long.slice(0, 256));
  });

  it("Next goes on to the following field with the keyboard up; nothing typed is corrected", async () => {
    await openPassword();
    const props = (id: string) => screen.getByTestId(id).props;
    for (const id of ["password-current", "password-new"]) {
      expect(props(id)).toMatchObject({ returnKeyType: "next", submitBehavior: "submit" });
    }
    await fireEvent.press(screen.getByTestId("password-show"));
    for (const id of ["password-current", "password-new", "password-again"]) {
      expect(props(id)).toMatchObject({
        secureTextEntry: false,
        autoCapitalize: "none",
        autoCorrect: false,
        spellCheck: false,
        smartInsertDelete: false,
      });
    }
  });

  it("a wrong current password, with no lost answer before it, is only that", async () => {
    await openPassword();
    await fireEvent.changeText(screen.getByTestId("password-current"), "not this one");
    await fireEvent.press(screen.getByTestId("password-submit"));
    await settle(100);
    expect(screen.getByTestId("password-current").props).toMatchObject({
      value: "",
      accessibilityLabel: expect.stringContaining(t("site:account.password.wrongCurrent")),
    });
  });
});

/** The forms of Profile, and what each is refused for in one of its fields. */
describe("the answer to a form", () => {
  const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
  const openPassword = async (current: string) => {
    const opened = await openApp(["profile-settings", "password-row"]);
    await type("password-current", current);
    await type("password-new", "Bb2!bbbbbbbb");
    await type("password-again", "Bb2!bbbbbbbb");
    return opened;
  };
  const FORMS = [
    {
      what: "a name",
      open: async () => {
        const opened = await openApp(["profile-settings", "name-row"]);
        server.fail(/^PATCH \/me$/, { status: 400, issues: [{ path: "lastName" }] });
        return opened;
      },
      at: "/profile/settings/name",
      page: "screen-name",
      row: "name-row",
      when: /^PATCH \/me$/,
      send: "name-save",
      field: "name-last",
      other: "name-first",
      whole: "name-error",
      says: "account.error.placeholderName",
    },
    {
      what: "the password there is",
      open: () => openPassword("not this one"),
      at: "/profile/settings/password",
      page: "screen-password",
      row: "password-row",
      when: /^POST \/me\/password$/,
      send: "password-submit",
      field: "password-current",
      other: "password-new",
      whole: "password-error",
      says: "site:account.password.wrongCurrent",
    },
    {
      what: "a new password",
      open: async () => {
        const opened = await openPassword("Aa1!aaaaaaaa");
        server.fail(/^POST \/me\/password$/, { status: 422, reason: "weak_password" });
        return opened;
      },
      at: "/profile/settings/password",
      page: "screen-password",
      row: "password-row",
      when: /^POST \/me\/password$/,
      send: "password-submit",
      field: "password-new",
      other: "password-current",
      whole: "password-error",
      says: "site:auth.weakPassword",
    },
    {
      what: "the password for Delete account",
      open: async () => {
        const opened = await openApp(["profile-account"]);
        await fireEvent.press(await screen.findByTestId("account-delete"));
        await answerYes();
        await waitFor(() => expect(opened.r.getPathname()).toBe("/profile/account/delete"));
        await settle();
        await type("delete-password", "not this one");
        return opened;
      },
      at: "/profile/account/delete",
      page: "screen-delete-account",
      row: "account-delete",
      when: /^DELETE \/me$/,
      send: "delete-submit",
      field: "delete-password",
      other: null,
      whole: "delete-error",
      says: "site:account.delete.wrongPassword",
    },
  ] as const;
  const CODE = {
    what: "the code of the email",
    open: async () => {
      const opened = await openApp(["profile-settings", "account-verify-email"], {
        emailVerified: false,
      });
      await type("verify-code", "123456");
      return opened;
    },
    at: "/profile/settings/email",
    page: "screen-verify-email",
    row: "account-verify-email",
    when: /^POST \/auth\/verify-email$/,
    send: "verify-submit",
    field: "verify-code",
    whole: "verify-error",
  } as const;
  const label = (id: string) => screen.getByTestId(id).props.accessibilityLabel as string;

  it.each([FORMS[0], FORMS[2], FORMS[3], CODE])(
    "$what, not sent, and Back was pressed meanwhile: said, once the page in front has the cursor",
    async ({ open, page, row, when, send }) => {
      await open();
      server.trouble = [];
      server.fail(when, "unreachable");
      const release = server.hold(when);
      await fireEvent.press(screen.getByTestId(send));
      await settle(20);
      heard = [];
      await fireEvent.press(within(screen.getByTestId(page)).getByTestId("header-back"));
      await release();
      await settle(1500);
      expect(screen.queryByTestId(page)).toBeNull();
      expect(heard).toEqual([`focus:${row}`, `said:${t("noAnswer.tryAgain")}`]);
    },
  );

  it.each([FORMS[2], FORMS[3], CODE])(
    "$what, not sent while another tab is open: said there once, and it stands above the button",
    async ({ open, at, when, send, field, whole }) => {
      const { r } = await open();
      server.trouble = [];
      server.fail(when, "unreachable");
      const typed = screen.getByTestId(field).props.value as string;
      const release = server.hold(when);
      await fireEvent.press(screen.getByTestId(send));
      await act(async () => router.navigate("/" as never));
      await waitFor(() => expect(r.getPathname()).toBe("/"));
      // That page has been named, and has said what it has to say itself.
      await settle(1500);
      heard = [];
      await release();
      await settle(900);
      expect(r.getPathname()).toBe("/");
      expect(heard).toEqual([`said:${t("noAnswer.tryAgain")}`]);
      // Back there, the page is as it was left: what was typed, and the reason under it.
      await act(async () => router.navigate(at as never));
      await waitFor(() => expect(r.getPathname()).toBe(at));
      expect(within(screen.getByTestId(whole)).getByText(t("noAnswer.tryAgain"))).toBeTruthy();
      expect(screen.getByTestId(field).props.value).toBe(typed);
      expect(order(new RegExp(`^(${field}|${whole}|${send})$`))).toEqual([field, whole, send]);
      await settle();
      expect(said()).toEqual([t("noAnswer.tryAgain")]);
    },
  );

  it.each(FORMS)(
    "$what, refused while another tab is open: said there once, and it stands at the field",
    async ({ open, at, when, send, field, whole, says }) => {
      const { r } = await open();
      const release = server.hold(when);
      await fireEvent.press(screen.getByTestId(send));
      await act(async () => router.navigate("/" as never));
      await waitFor(() => expect(r.getPathname()).toBe("/"));
      heard = [];
      await release();
      await settle(1500);
      expect(r.getPathname()).toBe("/");
      expect(said().filter((s) => s === t(says))).toHaveLength(1);
      // After the name of the tab, so it is heard whole; the cursor is not taken away from there.
      expect(heard.indexOf(`said:${t(says)}`)).toBeGreaterThan(heard.indexOf("focus:home-title"));
      expect(heard).toContain("focus:home-title");
      expect(heard).not.toContain(`focus:${field}`);
      await act(async () => router.navigate(at as never));
      await waitFor(() => expect(r.getPathname()).toBe(at));
      expect(label(field)).toContain(t(says));
      expect(screen.queryByTestId(whole)).toBeNull();
    },
  );

  it.each(FORMS)(
    "$what, refused: the field says so until it is typed into again",
    async ({ open, send, field, other, says }) => {
      await open();
      const name = label(field);
      await fireEvent.press(screen.getByTestId(send));
      await settle(100);
      expect(label(field)).toBe(`${name}, ${t(says)}`);
      expect(landedOn()).toBe(`focus:${field}`);
      if (other) await type(other, "Cc3!cccccccc");
      expect(label(field)).toBe(`${name}, ${t(says)}`);
      await type(field, "D");
      expect(label(field)).toBe(name);
      expect(screen.queryByTestId(`${field}-error`)).toBeNull();
    },
  );
});
