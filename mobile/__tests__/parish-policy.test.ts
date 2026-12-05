/**
 * What the parish web view may load (DESIGN-1.1 §6.4): the address parser, the site's scope,
 * the user-initiated rule, the decision for every kind of load, start redirects, downloads
 * and the giving rule as the decision applies it. Each `it.each` row is one case.
 */
import {
  decide,
  hostInScope,
  inScope,
  intentFallback,
  isFileDownload,
  openableOutside,
  siteScope,
  startUrl,
  userInitiated,
  widenScopes,
  type DecideContext,
  type Scope,
} from "@/parish/web/policy";
import { displayHost, parseUrl, punycode } from "@/parish/web/url";
import {
  createOpener,
  createSpokenWait,
  SPOKEN_CAP_MS,
  SPOKEN_WAIT_ANDROID_MS,
} from "@/parish/openOutside";
import { hostLineParts, MIN_WEB_HEIGHT, parishWebHeight } from "@/parish/ParishWebView";
import { parishWebState } from "@/parish/state";

const HOLY: Scope = { root: "holyname.org", exact: false, pathPrefix: "" };
const ctx = (over: Partial<DecideContext> = {}): DecideContext => ({
  now: 10_000,
  lastGestureAt: 0,
  loadedOnce: true,
  platform: "ios",
  ...over,
});

describe("reading an address as the browser does", () => {
  it.each([
    ["https://WWW.HolyName.ORG/Mass", "www.holyname.org", "/Mass"],
    ["  https://holyname.org  ", "holyname.org", "/"],
    ["https:holyname.org/x", "holyname.org", "/x"],
    ["https:\\\\holyname.org\\a\\b", "holyname.org", "/a/b"],
    ["https://holyname.org@evil.example/", "evil.example", "/"],
    ["https://evil.example\\@holyname.org/", "evil.example", "/@holyname.org/"],
    ["https://holyname.org./x", "holyname.org", "/x"],
    ["https://hol%79name.org/", "holyname.org", "/"],
    ["https://holyname.org/a/./b/../c", "holyname.org", "/a/c"],
    ["https://holyname.org/a/%2e%2E/b", "holyname.org", "/b"],
    ["https://ho\tly\nname.org/", "holyname.org", "/"],
    ["https://münchen.de/pfarrei", "xn--mnchen-3ya.de", "/pfarrei"],
    ["https://holyname.org:443/", "holyname.org", "/"],
  ])("%s → host %s, path %s", (input, host, path) => {
    const u = parseUrl(input);
    expect(u?.hostname).toBe(host);
    expect(u?.pathname).toBe(path);
  });

  it.each([
    ["not a url"],
    ["//holyname.org/relative"],
    ["https://"],
    ["https://exa mple.org/"],
    ["https://holyname.org:80x/"],
    ["https://[::1/"],
    ["https://ho%ZZly.org/"],
  ])("refuses %s", (input) => {
    expect(parseUrl(input)).toBeNull();
  });

  it("keeps the query and the fragment apart; drops the default port", () => {
    const u = parseUrl("https://holyname.org:443/bulletin?week=2#top");
    expect(u).toMatchObject({ search: "?week=2", hash: "#top", port: "" });
    expect(parseUrl("mailto:office@holyname.org?subject=Mass")).toMatchObject({
      protocol: "mailto:",
      hostname: "",
      search: "?subject=Mass",
    });
  });

  it("writes a host in its own script as punycode, and shows a host without www.", () => {
    expect(punycode("münchen")).toBe("mnchen-3ya");
    expect(punycode("bücher")).toBe("bcher-kva");
    expect(displayHost("www.holyname.org")).toBe("holyname.org");
  });
});

describe("the parish's site (scope)", () => {
  it.each([
    ["https://www.holyname.org/", { root: "holyname.org", exact: false, pathPrefix: "" }],
    ["http://holyname.org", { root: "holyname.org", exact: false, pathPrefix: "" }],
    ["https://parish.diocese.org.uk/", { root: "diocese.org.uk", exact: false, pathPrefix: "" }],
    ["https://stmary.weebly.com/", { root: "stmary.weebly.com", exact: true, pathPrefix: "" }],
    [
      "https://www.stjoseph.wixsite.com/parish",
      { root: "stjoseph.wixsite.com", exact: true, pathPrefix: "" },
    ],
    [
      "https://stanne.wordpress.com/about",
      { root: "stanne.wordpress.com", exact: true, pathPrefix: "" },
    ],
    [
      "https://sites.google.com/view/stpius/home",
      { root: "sites.google.com", exact: true, pathPrefix: "/view/stpius" },
    ],
    [
      "https://sites.google.com/site/stpaulparish",
      { root: "sites.google.com", exact: true, pathPrefix: "/site/stpaulparish" },
    ],
    [
      "https://sites.google.com/holyname.org/parish",
      { root: "sites.google.com", exact: true, pathPrefix: "/holyname.org/parish" },
    ],
    [
      "https://stmarks.ecatholic.com/",
      { root: "stmarks.ecatholic.com", exact: true, pathPrefix: "" },
    ],
    [
      "https://holyfamily.churchcenter.com/",
      { root: "holyfamily.churchcenter.com", exact: true, pathPrefix: "" },
    ],
  ])("%s", (url, scope) => {
    expect(siteScope(url)).toEqual(scope);
  });

  it.each([
    ["https://www.facebook.com/HolyNameParish"],
    ["https://m.facebook.com/HolyNameParish"],
    ["https://instagram.com/holyname"],
    ["https://youtu.be/abc"],
    ["https://www.youtube.com/@holyname"],
    ["https://linktr.ee/holyname"],
    ["https://bit.ly/holyname"],
    ["https://holyname.flocknote.com/"],
    ["https://www.google.com/maps/place/Holy+Name"],
    ["https://sites.google.com/"],
    ["https://sites.google.com/view"],
    ["https://weebly.com/"],
    ["https://www.wordpress.com/"],
    ["https://holyname.org.pushpay.com/"],
    ["https://www.givelify.com/holyname"],
    ["ftp://holyname.org/"],
    ["https://192.168.1.10/"],
    ["not a website"],
  ])("%s never opens in the app (null)", (url) => {
    expect(siteScope(url)).toBeNull();
  });

  it("a site's subdomains are inside it; another site and a look-alike are not", () => {
    const at = (url: string) => inScope([HOLY], parseUrl(url)!);
    expect(at("https://holyname.org/mass")).toBe(true);
    expect(at("https://media.holyname.org/a.jpg")).toBe(true);
    expect(at("https://holyname.org.evil.example/")).toBe(false);
    expect(at("https://notholyname.org/")).toBe(false);
  });

  it("an exact host keeps its www. twin only; a path prefix cannot be walked out of", () => {
    const weebly: Scope = { root: "stmary.weebly.com", exact: true, pathPrefix: "" };
    expect(inScope([weebly], parseUrl("https://www.stmary.weebly.com/x")!)).toBe(true);
    expect(inScope([weebly], parseUrl("https://other.weebly.com/x")!)).toBe(false);
    const gs: Scope = { root: "sites.google.com", exact: true, pathPrefix: "/view/stpius" };
    expect(inScope([gs], parseUrl("https://sites.google.com/view/stpius/mass")!)).toBe(true);
    expect(inScope([gs], parseUrl("https://sites.google.com/view/stpius")!)).toBe(true);
    expect(inScope([gs], parseUrl("https://sites.google.com/view/stpiusx")!)).toBe(false);
    expect(inScope([gs], parseUrl("https://sites.google.com/view/stpius/../other")!)).toBe(false);
  });

  it("the start address is the site's own https address", () => {
    expect(startUrl("http://holyname.org/")).toBe("https://holyname.org/");
    expect(startUrl("https://holyname.org/welcome")).toBe("https://holyname.org/welcome");
    expect(startUrl("mailto:office@holyname.org")).toBeNull();
  });
});

describe("a load a person started", () => {
  it.each([
    [{ url: "https://x.org/", navigationType: "click" }, ctx(), true],
    [{ url: "https://x.org/", navigationType: "formsubmit" }, ctx(), true],
    [{ url: "https://x.org/", navigationType: "other" }, ctx(), false],
    [{ url: "https://x.org/", hasGesture: true }, ctx(), true],
    [{ url: "https://x.org/", hasGesture: false }, ctx(), false],
    [{ url: "https://x.org/" }, ctx({ lastGestureAt: 9_200 }), true],
    [{ url: "https://x.org/" }, ctx({ lastGestureAt: 8_900 }), false],
    [{ url: "https://x.org/" }, ctx({ lastGestureAt: 0, now: 500 }), false],
  ])("%j → %s", (req, c, expected) => {
    expect(userInitiated(req, c)).toBe(expected);
  });
});

describe("deciding each load", () => {
  const top = (url: string, extra: Record<string, unknown> = {}) => ({
    url,
    isTopFrame: true,
    navigationType: "other",
    ...extra,
  });
  const tapped = (url: string) => top(url, { navigationType: "click" });

  it.each([
    ["a page of the site", top("https://holyname.org/mass-times"), "allow"],
    ["a page on a subdomain", top("https://www.holyname.org/"), "allow"],
    ["the site's own PDF bulletin on iOS", top("https://holyname.org/bulletin.pdf"), "allow"],
    ["an unknown scheme nobody tapped", top("zoommtg://zoom.us/join"), "block"],
    ["a script address", tapped("javascript:alert(1)"), "block"],
    ["a file address", tapped("file:///etc/hosts"), "block"],
    ["about:blank as the page", top("about:blank"), "block"],
    ["data: as the page", top("data:text/html,hi"), "block"],
    ["another site nobody tapped (after the first page)", top("https://ads.example/"), "block"],
    ["a giving page nobody tapped", top("https://holyname.org/give"), "block"],
    ["an http page of another site nobody tapped", top("http://other.example/"), "block"],
    ["mail nobody tapped", top("mailto:office@holyname.org"), "block"],
  ])("%s → %j", (_name, req, expected) => {
    expect(decide(req, [HOLY], ctx())).toEqual(expected);
  });

  it.each([
    ["another site", "https://diocese.example/events", "https://diocese.example/events"],
    ["the parish's giving page", "https://holyname.org/online-giving", null],
    ["a giving provider", "https://pushpay.com/g/holyname", null],
    ["PayPal", "https://www.paypal.com/donate?hosted_button_id=X", null],
    ["a Word file", "https://holyname.org/forms/registration.docx", null],
    ["a calendar file", "https://holyname.org/events.ics", null],
    ["email", "mailto:office@holyname.org", null],
    ["a phone number", "tel:+19045550100", null],
    ["a text message", "sms:+19045550100", null],
    ["maps", "maps:?q=Holy+Name", null],
    ["another app's link", "zoommtg://zoom.us/join?confno=1", null],
    ["an http page of another site", "http://other.example/", null],
    ["the Facebook page", "https://www.facebook.com/holyname", null],
  ])("tapped: %s opens outside", (_name, url, opened) => {
    expect(decide(tapped(url), [HOLY], ctx())).toEqual({ outside: opened ?? url });
  });

  it("an http page of the site is loaded as https instead; a giving one is not", () => {
    expect(decide(top("http://holyname.org/mass"), [HOLY], ctx())).toEqual({
      upgrade: "https://holyname.org/mass",
    });
    expect(decide(tapped("http://holyname.org/donate"), [HOLY], ctx())).toEqual({
      outside: "http://holyname.org/donate",
    });
  });

  it("Android: a PDF opens outside (its web view cannot show one); other files too", () => {
    const android = ctx({ platform: "android" });
    expect(decide(tapped("https://holyname.org/bulletin.pdf"), [HOLY], android)).toEqual({
      outside: "https://holyname.org/bulletin.pdf",
    });
    expect(decide(top("https://holyname.org/bulletin.pdf"), [HOLY], android)).toBe("block");
    expect(isFileDownload(parseUrl("https://x.org/a.PDF")!, "ios")).toBe(false);
    expect(isFileDownload(parseUrl("https://x.org/a.mp3")!, "ios")).toBe(true);
    expect(isFileDownload(parseUrl("https://x.org/pdf")!, "android")).toBe(false);
  });

  it("Android: a tap reported by the platform (hasGesture) opens outside", () => {
    expect(
      decide(
        { url: "https://other.example/", hasGesture: true },
        [HOLY],
        ctx({ platform: "android" }),
      ),
    ).toEqual({ outside: "https://other.example/" });
  });

  it("the page guard's record of a tap within a second counts; an older one does not", () => {
    const req = top("https://other.example/");
    expect(decide(req, [HOLY], ctx({ lastGestureAt: 9_500 }))).toEqual({
      outside: "https://other.example/",
    });
    expect(decide(req, [HOLY], ctx({ lastGestureAt: 8_000 }))).toBe("block");
  });

  describe("frames inside the page", () => {
    const frame = (url: string, extra: Record<string, unknown> = {}) => ({
      url,
      isTopFrame: false,
      navigationType: "other",
      ...extra,
    });
    it.each([
      ["a YouTube livestream", frame("https://www.youtube.com/embed/live")],
      ["a map", frame("https://www.google.com/maps/embed?pb=1")],
      ["a calendar", frame("https://calendar.google.com/calendar/embed")],
      ["about:blank", frame("about:blank")],
      ["a srcdoc frame's data", frame("data:text/html,<p>")],
      ["Android: an embed's redirect (isTopFrame false)", frame("https://m.youtube.com/x")],
      [
        "a tap in the page does not open a frame's own load",
        frame("https://www.youtube.com/embed/x"),
      ],
    ])("%s loads in place", (_name, req) => {
      expect(decide(req, [HOLY], ctx({ lastGestureAt: 9_900 }))).toBe("allow");
    });

    it("a link tapped inside an embed that leaves the site opens outside", () => {
      expect(
        decide(
          frame("https://www.youtube.com/watch?v=1", { navigationType: "click" }),
          [HOLY],
          ctx(),
        ),
      ).toEqual({ outside: "https://www.youtube.com/watch?v=1" });
      expect(
        decide(frame("https://www.youtube.com/watch?v=1", { hasGesture: true }), [HOLY], ctx()),
      ).toEqual({ outside: "https://www.youtube.com/watch?v=1" });
    });

    it("a giving frame is refused; an http frame is refused (never mixed content)", () => {
      expect(decide(frame("https://secure.givelify.com/donate/x"), [HOLY], ctx())).toBe("block");
      expect(decide(frame("https://js.stripe.com/v3/elements"), [HOLY], ctx())).toBe("block");
      expect(decide(frame("http://holyname.org/widget"), [HOLY], ctx())).toBe("block");
    });

    it.each([
      ["a giving widget", frame("https://secure.givelify.com/widget")],
      ["the parish's own giving page in a frame", frame("https://holyname.org/online-giving")],
      ["PayPal's donate frame", frame("https://www.paypal.com/donate/buttons")],
      ["a download in a frame", frame("https://holyname.org/forms/registration.docx")],
      ["a calendar file in a frame", frame("https://calendar.example/feed.ics")],
      ["another app's link from a frame", frame("zoommtg://zoom.us/join")],
      ["mail from a frame", frame("mailto:office@holyname.org")],
    ])(
      "%s that starts loading just after a tap on the page opens nothing (only the platform's signal counts)",
      (_name, req) => {
        expect(decide(req, [HOLY], ctx({ lastGestureAt: 9_900 }))).toBe("block");
        expect(decide(req, [HOLY], ctx({ lastGestureAt: 9_900, platform: "android" }))).toBe(
          "block",
        );
      },
    );

    it("a giving frame is refused even when tapped; a download tapped in a frame opens outside", () => {
      expect(
        decide(
          frame("https://secure.givelify.com/donate/x", { navigationType: "click" }),
          [HOLY],
          ctx(),
        ),
      ).toBe("block");
      expect(
        decide(
          frame("https://holyname.org/forms/registration.docx", { hasGesture: true }),
          [HOLY],
          {
            ...ctx(),
            platform: "android",
          },
        ),
      ).toEqual({ outside: "https://holyname.org/forms/registration.docx" });
    });
  });

  describe("an Android intent: link", () => {
    const intent =
      "intent://scan/#Intent;scheme=zxing;package=com.google.zxing.client.android;S.browser_fallback_url=https%3A%2F%2Fzxing.org%2F;end";
    it("tapped: its https fallback opens outside", () => {
      expect(intentFallback(intent)).toBe("https://zxing.org/");
      expect(decide(tapped(intent), [HOLY], ctx())).toEqual({ outside: "https://zxing.org/" });
    });
    it("without an https fallback, or untapped, nothing happens", () => {
      expect(decide(tapped("intent://scan/#Intent;scheme=zxing;end"), [HOLY], ctx())).toBe("block");
      expect(
        decide(
          tapped("intent://x/#Intent;S.browser_fallback_url=http%3A%2F%2Fzxing.org;end"),
          [HOLY],
          ctx(),
        ),
      ).toBe("block");
      expect(decide(top(intent), [HOLY], ctx())).toBe("block");
    });
  });
});

describe("start redirects (before the first page loaded, nobody tapped)", () => {
  const first = ctx({ loadedOnce: false });
  const load = (url: string) => ({ url, isTopFrame: true, navigationType: "other" });

  it("a redirect to another site asks to widen; a tapped one does not", () => {
    expect(decide(load("https://sites.google.com/view/holyname/home"), [HOLY], first)).toEqual({
      widen: "https://sites.google.com/view/holyname/home",
    });
    expect(
      decide({ ...load("https://other.example/"), navigationType: "click" }, [HOLY], first),
    ).toEqual({ outside: "https://other.example/" });
  });

  it(".org → sites.google.com/view/x widens to that host and prefix only", () => {
    const next = widenScopes([HOLY], "https://sites.google.com/view/holyname/home");
    expect(next).toEqual([
      HOLY,
      { root: "sites.google.com", exact: true, pathPrefix: "/view/holyname" },
    ]);
    expect(inScope(next!, parseUrl("https://sites.google.com/view/other")!)).toBe(false);
  });

  it(".org → a diocese .org widens to the diocese's registrable domain", () => {
    expect(widenScopes([HOLY], "https://www.dioceseofx.org/parishes/holy-name")).toEqual([
      HOLY,
      { root: "dioceseofx.org", exact: false, pathPrefix: "" },
    ]);
  });

  it.each([
    ["www.google.com", "https://www.google.com/search?q=holy+name"],
    ["a giving host", "https://holyname.pushpay.com/"],
    ["a giving page", "https://www.dioceseofx.org/donate"],
    ["a social page", "https://www.facebook.com/holyname"],
    ["a platform root", "https://www.wixsite.com/"],
    ["http", "http://www.dioceseofx.org/"],
  ])(".org → %s never widens (state D)", (_name, url) => {
    expect(widenScopes([HOLY], url)).toBeNull();
  });

  it("a fourth hop is refused; three are taken", () => {
    let scopes: Scope[] | null = [HOLY];
    for (const host of ["a.org", "b.org", "c.org"]) {
      scopes = widenScopes(scopes!, `https://${host}/`);
      expect(scopes).not.toBeNull();
    }
    expect(scopes).toHaveLength(4);
    expect(widenScopes(scopes!, "https://d.org/")).toBeNull();
  });
});

describe("whose messages the app hears", () => {
  const GOOGLE: Scope = { root: "sites.google.com", exact: true, pathPrefix: "/view/holyname" };
  const WIX: Scope = { root: "holyname.wixsite.com", exact: true, pathPrefix: "" };
  it.each([
    ["the parish's site", [HOLY], "holyname.org", true],
    ["a subdomain of it", [HOLY], "www.holyname.org", true],
    ["a YouTube frame", [HOLY], "www.youtube.com", false],
    ["an ad frame", [HOLY], "ads.example", false],
    ["a look-alike", [HOLY], "holyname.org.evil.example", false],
    [
      "a sites.google.com site (its host: a frame sends no path)",
      [GOOGLE],
      "sites.google.com",
      true,
    ],
    ["a site builder's exact host", [WIX], "holyname.wixsite.com", true],
    ["another site on the same builder", [WIX], "other.wixsite.com", false],
  ])("%s → %s", (_name, scopes, host, expected) => {
    expect(hostInScope(scopes as Scope[], host as string)).toBe(expected);
  });

  it.each([
    ["https://holyname.org/give", true],
    ["http://holyname.org/", true],
    ["mailto:office@holyname.org", true],
    ["tel:+15555550100", true],
    ["javascript:alert(1)", false],
    ["file:///etc/hosts", false],
    ["zoommtg://zoom.us/join", false],
    ["intent://x/#Intent;end", false],
    ["not a url", false],
  ])("the guard may ask to open %s outside: %s", (url, expected) => {
    expect(openableOutside(url)).toBe(expected);
  });
});

describe("opening outside the app", () => {
  const make = (screenReader = false) => {
    let now = 10_000;
    const opened: string[] = [];
    const said: string[] = [];
    const waits: { text: string; fn: () => void }[] = [];
    const opener = createOpener({
      now: () => now,
      screenReaderOn: async () => screenReader,
      say: (text) => said.push(text),
      open: (url) => opened.push(url),
      canOpen: async (url) => url.startsWith("zoommtg:"),
      afterSpoken: (text, fn) => waits.push({ text, fn }),
    });
    return {
      opener,
      opened,
      said,
      waits,
      tick: (ms: number) => {
        now += ms;
      },
    };
  };
  const settle = () => new Promise((r) => setTimeout(r, 0));

  it("a web address opens in the browser at once without a screen reader", async () => {
    const o = make();
    o.opener("https://diocese.example/", "Opens in your browser.");
    await settle();
    expect(o.opened).toEqual(["https://diocese.example/"]);
    expect(o.said).toEqual([]);
  });

  it("with a screen reader, 'Opens in your browser' is said first and the browser opens once it has been said", async () => {
    const o = make(true);
    o.opener("https://diocese.example/", "Opens in your browser.");
    await settle();
    expect(o.said).toEqual(["Opens in your browser."]);
    expect(o.opened).toEqual([]);
    expect(o.waits.map((w) => w.text)).toEqual(["Opens in your browser."]);
    o.waits[0]!.fn();
    expect(o.opened).toEqual(["https://diocese.example/"]);
  });

  describe("the wait after 'Opens in your browser'", () => {
    const make = (os: string) => {
      const listeners: ((a: string) => void)[] = [];
      const timers: { fn: () => void; ms: number; cancelled: boolean }[] = [];
      let stopped = 0;
      const wait = createSpokenWait({
        os,
        onFinished: (l) => {
          listeners.push(l);
          return () => {
            stopped += 1;
          };
        },
        later: (fn, ms) => {
          const timer = { fn, ms, cancelled: false };
          timers.push(timer);
          return () => {
            timer.cancelled = true;
          };
        },
      });
      return { wait, listeners, timers, stopped: () => stopped };
    };

    it("iOS: the browser opens when VoiceOver has finished saying it (not another announcement)", () => {
      const w = make("ios");
      const fn = jest.fn();
      w.wait("Opens in your browser.", fn);
      expect(w.timers[0]!.ms).toBe(SPOKEN_CAP_MS);
      w.listeners[0]!("Hail Mary loaded");
      expect(fn).not.toHaveBeenCalled();
      w.listeners[0]!("Opens in your browser.");
      expect(fn).toHaveBeenCalledTimes(1);
      expect(w.timers[0]!.cancelled).toBe(true);
      expect(w.stopped()).toBe(1);
      w.timers[0]!.fn();
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it("iOS: at most 1.5 s when the end is never reported", () => {
      const w = make("ios");
      const fn = jest.fn();
      w.wait("Opens in your browser.", fn);
      w.timers[0]!.fn();
      expect(fn).toHaveBeenCalledTimes(1);
      expect(w.stopped()).toBe(1);
      w.listeners[0]!("Opens in your browser.");
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it("Android: about the phrase's length (TalkBack reports no end)", () => {
      const w = make("android");
      const fn = jest.fn();
      w.wait("Opens in your browser.", fn);
      expect(w.listeners).toHaveLength(0);
      expect(w.timers[0]!.ms).toBe(SPOKEN_WAIT_ANDROID_MS);
      expect(SPOKEN_WAIT_ANDROID_MS).toBeGreaterThanOrEqual(1200);
      w.timers[0]!.fn();
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  it("at most one open a second; mail and phone at once; another app's link only when it can open", async () => {
    const o = make();
    o.opener("mailto:office@holyname.org", "x");
    o.opener("tel:+15555550100", "x");
    o.tick(1000);
    o.opener("tel:+15555550100", "x");
    o.tick(1000);
    o.opener("zoommtg://zoom.us/join", "x");
    o.tick(1000);
    o.opener("whatsapp://send", "x");
    o.tick(1000);
    o.opener("not a url", "x");
    await settle();
    expect(o.opened).toEqual([
      "mailto:office@holyname.org",
      "tel:+15555550100",
      "zoommtg://zoom.us/join",
    ]);
  });
});

describe("the host line and the parish's state", () => {
  it("the name may be cut short; the separator (with spaces that do not break) and the host never", () => {
    expect(
      hostLineParts("Website of {name} · {host}", "Holy Name Cathedral", "holyname.org"),
    ).toEqual({
      lead: "Website of Holy Name Cathedral",
      sep: " · ",
      host: "holyname.org",
    });
    expect(hostLineParts("{name}的网站 · {host}", "圣名堂", "holyname.org")).toEqual({
      lead: "圣名堂的网站",
      sep: " · ",
      host: "holyname.org",
    });
    expect(hostLineParts("Witryna: {name} · {host}", "Katedra", "katedra.pl").lead).toBe(
      "Witryna: Katedra",
    );
  });

  it("the site keeps at least 320 pt (60% of the room) while the page around it scrolls", () => {
    // iPhone 17 Pro at the largest text: 874 tall, 62 + 34 of system bars, a 50 pt tab bar.
    expect(parishWebHeight(874, 96, 50)).toBe(437);
    // A small phone: never under 320.
    expect(parishWebHeight(568, 40, 50)).toBe(320);
    expect(MIN_WEB_HEIGHT).toBe(320);
  });

  const state = (website: unknown, over: Record<string, unknown> = {}) =>
    parishWebState({
      body: website === "absent" ? {} : { website: website as never },
      loading: false,
      online: true,
      failed: false,
      inApp: true,
      ...over,
    });

  it.each([
    ["no field (a server from before websites)", "absent", "unknown"],
    ["none listed", null, "none"],
    ["an https site", { url: "https://www.holyname.org/", host: "x", secure: true }, "web"],
    ["an http-only site", { url: "http://holyname.org/", host: "x", secure: false }, "cantShow"],
    ["a Facebook page", { url: "https://facebook.com/x", host: "x", secure: true }, "elsewhere"],
    ["a giving host", { url: "https://pushpay.com/g/x", host: "x", secure: true }, "elsewhere"],
    ["not an address", { url: "javascript:alert(1)", host: "x", secure: true }, "none"],
  ])("%s → %s", (_name, website, kind) => {
    expect(state(website).kind).toBe(kind);
  });

  it("offline, a failed first load, and the web view turned off", () => {
    const site = { url: "https://www.holyname.org/", host: "x", secure: true };
    expect(state(site, { online: false }).kind).toBe("offline");
    expect(state(site, { failed: true }).kind).toBe("cantShow");
    expect(state(site, { inApp: false }).kind).toBe("cantShow");
    expect(state(site)).toMatchObject({
      kind: "web",
      url: "https://www.holyname.org/",
      host: "holyname.org",
      scope: { root: "holyname.org", exact: false, pathPrefix: "" },
    });
    expect(
      parishWebState({ body: null, loading: true, online: true, failed: false, inApp: true }).kind,
    ).toBe("loading");
  });
});
