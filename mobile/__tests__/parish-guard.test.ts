/**
 * The page guard (DESIGN-1.1 §6.4, GUARD_JS), run on a document: giving frames go as they
 * appear, download links and forms that leave the site become messages to the app,
 * `window.open` asks the app, taps are recorded at most once every 250 ms, and the guard
 * decides exactly as the app's own policy does.
 *
 * The document is jsdom's (the version jest-environment-jsdom brings), opened directly: the
 * React Native preset's setup cannot run under the jsdom test environment.
 */
import { isGiving } from "@/parish/web/giving";
import {
  buildGuardJs,
  DIALOGS_BACK_JS,
  guardNonce,
  QUIET_DIALOGS_JS,
  readGuardMessage,
} from "@/parish/web/guard";
import { inScope, type Scope } from "@/parish/web/policy";
import { parseUrl } from "@/parish/web/url";

type Page = Window &
  typeof globalThis & {
    ReactNativeWebView: { postMessage: jest.Mock };
    __vfIsGiving: (href: string) => boolean;
    __vfInScope: (href: string) => boolean;
    eval: (code: string) => unknown;
  };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require("jsdom") as {
  JSDOM: new (html: string, options: Record<string, unknown>) => { window: Page };
};

const HOLY: Scope = { root: "holyname.org", exact: false, pathPrefix: "" };
const win = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "https://holyname.org/parish-life",
  runScripts: "outside-only",
}).window;
const document = win.document;
const messages = () =>
  win.ReactNativeWebView.postMessage.mock.calls.map(([m]) => JSON.parse(m as string) as unknown);

let now = 1_000_000;
beforeAll(() => {
  win.Date.now = () => now;
  win.ReactNativeWebView = { postMessage: jest.fn() };
  // The guard runs inside the page, as the web view injects it.
  win.eval(buildGuardJs([HOLY], "ios"));
});
beforeEach(() => {
  now += 10_000;
  win.ReactNativeWebView.postMessage.mockClear();
  document.body.innerHTML = "";
});

const flush = () => new Promise((r) => win.setTimeout(r, 0));

describe("giving frames", () => {
  it("are removed as they appear; other frames stay", async () => {
    document.body.innerHTML = `<iframe id="yt" src="https://www.youtube.com/embed/live"></iframe>`;
    const give = document.createElement("iframe");
    give.src = "https://secure.givelify.com/donate/holyname";
    document.body.appendChild(give);
    const wrapper = document.createElement("div");
    wrapper.innerHTML = `<embed src="https://holyname.org/donate/widget"><object data="https://www.paypal.com/x"></object>`;
    document.body.appendChild(wrapper);
    await flush();
    expect(document.querySelectorAll("iframe,embed,object")).toHaveLength(1);
    expect(document.getElementById("yt")).not.toBeNull();
  });

  it("a frame whose address turns into a giving page is removed too", async () => {
    document.body.innerHTML = `<iframe id="f" src="https://holyname.org/calendar"></iframe>`;
    await flush();
    document.getElementById("f")!.setAttribute("src", "https://tithe.ly/give?c=1");
    await flush();
    expect(document.getElementById("f")).toBeNull();
  });
});

describe("links and windows", () => {
  it("a download link becomes { open, outside: true } after a tap record", () => {
    document.body.innerHTML = `<a id="a" href="/forms/registration.docx"><span id="s">Form</span></a>`;
    const click = new win.MouseEvent("click", { bubbles: true, cancelable: true });
    document.getElementById("s")!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(messages()).toEqual([
      { gesture: 1 },
      { open: "https://holyname.org/forms/registration.docx", outside: true },
    ]);
  });

  it("a link with a download attribute too; an ordinary link is left to the app's decision", () => {
    document.body.innerHTML = `<a id="d" download href="/media/x">x</a><a id="p" href="#mass">Mass</a>`;
    const d = new win.MouseEvent("click", { bubbles: true, cancelable: true });
    document.getElementById("d")!.dispatchEvent(d);
    expect(d.defaultPrevented).toBe(true);
    now += 1000;
    win.ReactNativeWebView.postMessage.mockClear();
    const p = new win.MouseEvent("click", { bubbles: true, cancelable: true });
    document.getElementById("p")!.dispatchEvent(p);
    expect(p.defaultPrevented).toBe(false);
    expect(messages()).toEqual([{ gesture: 1 }]);
  });

  it("window.open asks the app with { open } and opens nothing itself", () => {
    expect(win.open("https://diocese.example/events")).toBeNull();
    expect(win.open("/bulletin")).toBeNull();
    expect(messages()).toEqual([
      { open: "https://diocese.example/events" },
      { open: "https://holyname.org/bulletin" },
    ]);
  });
});

describe("forms (D1)", () => {
  /** A tap on the form's button, then its submit (as a person sends a form). */
  const submit = (form: HTMLFormElement) => {
    form.dispatchEvent(new win.Event("pointerdown", { bubbles: true }));
    const ev = new win.Event("submit", { bubbles: true, cancelable: true });
    form.dispatchEvent(ev);
    return ev;
  };

  it("a POST form to another site is stopped and the current page opens outside", () => {
    document.body.innerHTML = `<form id="f" method="post" action="https://www.paypal.com/donate"><input name="hosted_button_id" value="X"></form>`;
    const ev = submit(document.getElementById("f") as HTMLFormElement);
    expect(ev.defaultPrevented).toBe(true);
    expect(messages()).toEqual([
      { gesture: 1 },
      { open: "https://holyname.org/parish-life", outside: true },
    ]);
  });

  it("a GET form that leaves the site opens its full address outside", () => {
    document.body.innerHTML = `<form id="f" action="https://search.example/find"><input name="q" value="holy name"><input name="lang" value="en"></form>`;
    const ev = submit(document.getElementById("f") as HTMLFormElement);
    expect(ev.defaultPrevented).toBe(true);
    expect(messages()[1]).toEqual({
      open: "https://search.example/find?q=holy+name&lang=en",
      outside: true,
    });
  });

  it("a form on the site to the site's own giving page is stopped too", () => {
    document.body.innerHTML = `<form id="f" method="post" action="/give/checkout"><input name="amount" value="10"></form>`;
    expect(submit(document.getElementById("f") as HTMLFormElement).defaultPrevented).toBe(true);
  });

  it("a form that stays on the site submits as usual", () => {
    document.body.innerHTML = `<form id="f" method="post" action="/contact"><input name="m" value="hi"></form><form id="g" action="/search"><input name="q" value="mass"></form>`;
    expect(submit(document.getElementById("f") as HTMLFormElement).defaultPrevented).toBe(false);
    now += 1000;
    expect(submit(document.getElementById("g") as HTMLFormElement).defaultPrevented).toBe(false);
    expect(messages()).toEqual([{ gesture: 1 }, { gesture: 1 }]);
  });

  it("a script's form.submit() to another site is stopped; without a tap no tap is claimed", () => {
    document.body.innerHTML = `<form id="f" method="post" action="https://pushpay.com/g/holyname"></form>`;
    (document.getElementById("f") as HTMLFormElement).submit();
    // The app opens it outside only if a tap came within a second (none here: nothing opens).
    expect(messages()).toEqual([{ open: "https://holyname.org/parish-life", outside: true }]);
  });
});

describe("taps (D2)", () => {
  it("are reported at most once every 250 ms", () => {
    const tap = () => document.body.dispatchEvent(new win.Event("pointerdown", { bubbles: true }));
    tap();
    tap();
    now += 100;
    tap();
    now += 200;
    document.body.dispatchEvent(new win.KeyboardEvent("keydown", { bubbles: true }));
    expect(messages()).toEqual([{ gesture: 1 }, { gesture: 1 }]);
  });
});

describe("the guard decides as the app does", () => {
  it.each([
    "https://holyname.org/",
    "https://www.holyname.org/mass",
    "https://holyname.org/online-giving",
    "https://holyname.org/es/donaci%C3%B3n",
    "https://holyname.org/?page=donate",
    "https://give.holyname.org/",
    "https://holyname.org.evil.example/",
    "https://www.paypal.com/donate",
    "https://holyname.subsplash.com/give",
    "https://holyname.org/ko/%ED%97%8C%EA%B8%88",
    "https://www.youtube.com/embed/x",
  ])("%s", (url) => {
    const u = parseUrl(url)!;
    expect(win.__vfIsGiving(url)).toBe(isGiving(u));
    expect(win.__vfInScope(url)).toBe(inScope([HOLY], u));
  });

  it("injecting it again only updates the site it keeps to", () => {
    win.eval(
      buildGuardJs([HOLY, { root: "diocese.example", exact: false, pathPrefix: "" }], "ios"),
    );
    expect(win.__vfInScope("https://diocese.example/x")).toBe(true);
  });
});

describe("the page drawn", () => {
  const nonce = guardNonce(() => 0.25);
  const open = () => {
    const page = new JSDOM("<!doctype html><html><body><h1>Holy Name</h1></body></html>", {
      url: "https://holyname.org/",
      runScripts: "outside-only",
    }).window;
    page.ReactNativeWebView = { postMessage: jest.fn() };
    return page;
  };
  const sent = (page: Page) =>
    page.ReactNativeWebView.postMessage.mock.calls.map(([m]) => JSON.parse(m as string) as unknown);

  it("is said once its document is read (the app stops waiting for the first page)", () => {
    const page = open();
    // At document start (iOS, and Android with document-start scripts) the page is still read.
    Object.defineProperty(page.document, "readyState", { value: "loading", configurable: true });
    page.eval(buildGuardJs([HOLY], "ios", nonce));
    expect(sent(page)).toEqual([]);
    page.document.dispatchEvent(new page.Event("DOMContentLoaded"));
    expect(sent(page)).toEqual([{ shown: 1, n: nonce }]);
    page.document.dispatchEvent(new page.Event("DOMContentLoaded"));
    expect(sent(page)).toHaveLength(1);
    expect(readGuardMessage(JSON.stringify({ shown: 1, n: nonce }), nonce)).toEqual({
      kind: "shown",
    });
    // A frame cannot say it for the page.
    expect(readGuardMessage('{"shown":1}', nonce)).toBeNull();
  });

  it("is said at once by a guard that arrives after the document was read (Android's page start)", async () => {
    const page = open();
    page.eval(buildGuardJs([HOLY], "android", nonce));
    await new Promise((r) => page.setTimeout(r, 5));
    expect(sent(page).filter((m) => "shown" in (m as object))).toEqual([{ shown: 1, n: nonce }]);
  });
});

describe("pull down to reload (Android)", () => {
  const nonce = guardNonce(() => 0.75);
  const open = (os: "ios" | "android" = "android") => {
    const page = new JSDOM("<!doctype html><html><body><div id='menu'></div></body></html>", {
      url: "https://holyname.org/",
      runScripts: "outside-only",
    }).window;
    page.ReactNativeWebView = { postMessage: jest.fn() };
    page.eval(buildGuardJs([HOLY], os, nonce));
    return page;
  };
  /** What the guard said about the top, in order. */
  const tops = (page: Page) =>
    page.ReactNativeWebView.postMessage.mock.calls
      .map(([m]) => JSON.parse(m as string) as { top?: number; n?: string })
      .filter((m) => "top" in m)
      .map((m) => {
        expect(m.n).toBe(nonce);
        return m.top;
      });
  const scrollPage = (page: Page, y: number) => {
    Object.defineProperty(page, "scrollY", { value: y, configurable: true });
    page.document.dispatchEvent(new page.Event("scroll"));
  };
  const touch = (page: Page, type: string, fingers: number) => {
    const e = new page.Event(type, { bubbles: true });
    Object.defineProperty(e, "touches", { value: Array.from({ length: fingers }, () => ({})) });
    page.document.body.dispatchEvent(e);
  };

  it("may be pulled at the very top; not once it scrolls; again only when the finger lifts", () => {
    const page = open();
    expect(tops(page)).toEqual([1]);
    expect(readGuardMessage(JSON.stringify({ top: 1, n: nonce }), nonce)).toEqual({
      kind: "top",
      top: true,
    });
    expect(readGuardMessage(JSON.stringify({ top: 0, n: nonce }), nonce)).toEqual({
      kind: "top",
      top: false,
    });
    expect(readGuardMessage('{"top":1}', nonce)).toBeNull();
    touch(page, "touchstart", 1);
    scrollPage(page, 240);
    // Said at once: the drag that scrolls the page is never taken for a reload.
    expect(tops(page)).toEqual([1, 0]);
    // Dragged back up to the top with the finger still down: it goes on scrolling.
    scrollPage(page, 0);
    expect(tops(page)).toEqual([1, 0]);
    touch(page, "touchend", 0);
    expect(tops(page)).toEqual([1, 0, 1]);
    // A fling that ends at the top (no finger down) says so at once.
    scrollPage(page, 90);
    scrollPage(page, 0);
    expect(tops(page)).toEqual([1, 0, 1, 0, 1]);
  });

  it("an open menu or box scrolled away from its own top stops it until it is back or hidden", () => {
    const page = open();
    const menu = page.document.getElementById("menu")!;
    const shown = { value: () => [{}] };
    Object.defineProperty(menu, "getClientRects", { ...shown, configurable: true });
    Object.defineProperty(menu, "scrollTop", { value: 300, configurable: true });
    menu.dispatchEvent(new page.Event("scroll"));
    expect(tops(page)).toEqual([1, 0]);
    // The menu closes (no longer drawn) with its place kept: the page may be pulled again.
    Object.defineProperty(menu, "getClientRects", { value: () => [], configurable: true });
    touch(page, "touchend", 0);
    expect(tops(page)).toEqual([1, 0, 1]);
  });

  it("two fingers (zooming) are never a pull; iOS's guard says nothing (its web view pulls)", () => {
    const page = open();
    touch(page, "touchstart", 2);
    expect(tops(page)).toEqual([1, 0]);
    touch(page, "touchend", 1);
    expect(tops(page)).toEqual([1, 0]);
    touch(page, "touchend", 0);
    expect(tops(page)).toEqual([1, 0, 1]);
    const ios = open("ios");
    touch(ios, "touchstart", 1);
    scrollPage(ios, 100);
    touch(ios, "touchend", 0);
    expect(tops(ios)).toEqual([]);
  });
});

describe("messages from the page", () => {
  it("are read defensively", () => {
    expect(readGuardMessage('{"gesture":1}')).toEqual({ kind: "gesture" });
    expect(readGuardMessage('{"open":"https://x.org/","outside":true}')).toEqual({
      kind: "open",
      url: "https://x.org/",
      outside: true,
    });
    expect(readGuardMessage('{"open":"https://x.org/","outside":"yes"}')).toEqual({
      kind: "open",
      url: "https://x.org/",
      outside: false,
    });
    expect(readGuardMessage("not json")).toBeNull();
    expect(readGuardMessage('{"navigate":"https://x.org/"}')).toBeNull();
    expect(readGuardMessage({ open: "https://x.org/" })).toBeNull();
    expect(readGuardMessage(`{"open":"${"a".repeat(9000)}"}`)).toBeNull();
  });

  it("carry this web view's nonce; a message without it (a frame of another site) is not heard", () => {
    const nonce = guardNonce(() => 0.5);
    expect(nonce).toHaveLength(24);
    expect(guardNonce()).not.toBe(guardNonce());
    const page = new JSDOM("<!doctype html><html><body><a id='a' href='/x'>x</a></body></html>", {
      url: "https://holyname.org/",
      runScripts: "outside-only",
    }).window;
    page.ReactNativeWebView = { postMessage: jest.fn() };
    page.eval(buildGuardJs([HOLY], "ios", nonce));
    page.document
      .getElementById("a")!
      .dispatchEvent(new page.MouseEvent("pointerdown", { bubbles: true }));
    const sent = page.ReactNativeWebView.postMessage.mock.calls.map(([m]) => m as string);
    expect(sent.map((m) => JSON.parse(m))).toEqual([{ gesture: 1, n: nonce }]);
    expect(readGuardMessage(sent[0], nonce)).toEqual({ kind: "gesture" });
    // A frame cannot know the nonce: its faked tap and its "open outside" are ignored.
    expect(readGuardMessage('{"gesture":1}', nonce)).toBeNull();
    expect(readGuardMessage('{"gesture":1,"n":"guess"}', nonce)).toBeNull();
    expect(
      readGuardMessage('{"open":"https://anywhere.example/","outside":true}', nonce),
    ).toBeNull();
  });
});

/**
 * 1.5 polish: while a quiet try loads the parish's site out of sight (the card is what the member
 * sees and the screen reader is on), a dialog the site opens would come over the card with the
 * system's English button and take VoiceOver into a site nobody sees. Out of sight, nobody answers
 * the page's dialogs; on screen they are its own again (ParishWebView, parish-recovery.test.tsx).
 */
describe("a quiet try's dialogs", () => {
  /** The parish's page, with dialogs of its own that note each call (jsdom draws none). */
  const parishPage = () => {
    const page = new JSDOM("<!doctype html><html><body></body></html>", {
      url: "https://holyname.org/",
      runScripts: "outside-only",
    }).window;
    page.ReactNativeWebView = { postMessage: jest.fn() };
    const own = {
      alert: jest.fn(),
      confirm: jest.fn(() => true),
      prompt: jest.fn(() => "Anna"),
    };
    Object.assign(page, own);
    return { page, own };
  };
  const asks = (page: Page) => [
    page.eval('alert("Mass times have changed for Christmas")'),
    page.eval('confirm("Go to our new website?")'),
    page.eval('prompt("Your name")'),
  ];
  const calls = (own: Record<string, jest.Mock>) =>
    Object.values(own).map((dialog) => dialog.mock.calls.length);

  it("out of sight, nobody answers them: alert does nothing, confirm says no, prompt gives nothing", () => {
    const { page, own } = parishPage();
    // As the web view injects it before the site's own scripts: in front of the guard.
    page.eval(QUIET_DIALOGS_JS + buildGuardJs([HOLY], "ios"));
    expect(asks(page)).toEqual([undefined, false, null]);
    expect(calls(own)).toEqual([0, 0, 0]);
    // The guard behind it is whole.
    expect(page.__vfInScope("https://holyname.org/bulletin")).toBe(true);
    expect(page.__vfIsGiving("https://holyname.org/donate")).toBe(true);
  });

  it("on screen, they are the page's own again, also through a reference the site kept meanwhile", () => {
    const { page, own } = parishPage();
    page.eval(QUIET_DIALOGS_JS);
    page.eval("window.keptConfirm = window.confirm; window.keptAlert = window.alert;");
    expect(page.eval(DIALOGS_BACK_JS)).toBe(true);
    expect([page.alert, page.confirm, page.prompt]).toEqual([own.alert, own.confirm, own.prompt]);
    expect(asks(page)).toEqual([undefined, true, "Anna"]);
    expect(page.eval('keptConfirm("Leave this page?")')).toBe(true);
    page.eval('keptAlert("Welcome")');
    expect(calls(own)).toEqual([2, 2, 1]);
    expect(own.alert).toHaveBeenLastCalledWith("Welcome");
  });

  it("a dialog the site put in their place meanwhile stays the site's", () => {
    const { page, own } = parishPage();
    page.eval(QUIET_DIALOGS_JS);
    expect(page.eval('confirm("Go to our new website?")')).toBe(false);
    const sitesOwn = jest.fn();
    page.eval("window.alert = function (m) { window.shownInPage = m; };");
    page.confirm = sitesOwn;
    page.eval(DIALOGS_BACK_JS);
    page.eval('alert("Parish picnic Sunday")');
    expect(page.eval("window.shownInPage")).toBe("Parish picnic Sunday");
    expect(page.confirm).toBe(sitesOwn);
    expect(page.prompt).toBe(own.prompt);
    expect(own.alert).not.toHaveBeenCalled();
  });

  it("given back on a page never quieted (on screen from the start), nothing changes; quieted twice, it is once", () => {
    const { page, own } = parishPage();
    expect(page.eval(DIALOGS_BACK_JS)).toBe(true);
    expect([page.alert, page.confirm, page.prompt]).toEqual([own.alert, own.confirm, own.prompt]);
    page.eval(QUIET_DIALOGS_JS);
    const quieted = page.alert;
    page.eval(QUIET_DIALOGS_JS);
    expect(page.alert).toBe(quieted);
    page.eval(DIALOGS_BACK_JS);
    page.eval(DIALOGS_BACK_JS);
    expect([page.alert, page.confirm, page.prompt]).toEqual([own.alert, own.confirm, own.prompt]);
  });
});
