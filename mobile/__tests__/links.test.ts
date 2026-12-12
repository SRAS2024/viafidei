import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { Linking } from "react-native";

import { sourceLabel } from "@/components/Sources";
import type { ItemType } from "@/api/types";
import {
  asTheAppOpens,
  openExternal,
  pageForLink,
  pathForItem,
  routeForIncoming,
} from "@/routes/links";
import { inOwningTab } from "@/routes/nav";
import { LINK_PATH_PREFIXES, VERIFY_EMAIL_PATH } from "../app.config";

describe("incoming links", () => {
  it.each([
    ["https://etviafidei.com/prayers/hail-mary", "/prayers/hail-mary"],
    [
      "https://www.etviafidei.com/saints/saint-agnes-of-rome?utm=x#bio",
      "/saints/saint-agnes-of-rome",
    ],
    ["https://etviafidei.com/our-lady/lourdes/", "/our-lady/lourdes"],
    ["https://etviafidei.com/i/cmabc123", "/i/cmabc123"],
    ["viafidei://novenas/st-joseph", "/novenas/st-joseph"],
    ["/guides/how-to-pray-the-rosary", "/guides/how-to-pray-the-rosary"],
    ["https://etviafidei.com/saints/today", "/"],
    ["https://etviafidei.com/liturgical-calendar", "/calendar"],
    ["https://etviafidei.com/sources?letter=R", "/sources"],
    [
      "https://etviafidei.com/sources/for/cmpjatl600013128lpc9shxip",
      "/sources/for/cmpjatl600013128lpc9shxip",
    ],
    ["https://etviafidei.com/sources/for/x", "/"],
    ["https://etviafidei.com/", "/"],
  ])("%s → %s", (input, route) => {
    expect(routeForIncoming(input)).toBe(route);
  });

  it.each([
    "https://evil.example/prayers/hail-mary",
    "javascript:alert(1)",
    "https://etviafidei.com/admin/users",
    "https://etviafidei.com/api/v1/me",
    "https://etviafidei.com/prayers/../../admin",
    "https://etviafidei.com/prayers/<script>",
    "file:///etc/passwd",
  ])("%s opens the Explore main page, nothing else", (input) => {
    expect(routeForIncoming(input)).toBe("/");
  });
});

describe("1.2: the website's sections open the app's pages; a reminder keeps its session", () => {
  it.each([
    ["https://etviafidei.com/prayers", "/explore/prayers"],
    ["https://etviafidei.com/saints", "/explore/saints"],
    ["https://etviafidei.com/explore/litanies", "/explore/litanies"],
    ["https://etviafidei.com/parishes", "/parishes"],
    ["https://etviafidei.com/liturgical-calendar", "/calendar"],
    ["https://etviafidei.com/liturgy/readings?date=2026-12-06", "/calendar"],
    // A notification's own path names the reminder it is for: the page shows Complete.
    ["/prayers/hail-mary?session=r1", "/prayers/hail-mary?session=r1"],
    ["/hours/morning?session=abc_1", "/hours/morning?session=abc_1"],
    ["/explore/prayers?session=r1", "/explore/prayers?session=r1"],
    // Never from a web link, and never an id the scheduler would not write.
    ["https://etviafidei.com/prayers/hail-mary?session=r1", "/prayers/hail-mary"],
    ["viafidei://prayers/hail-mary?session=r1", "/prayers/hail-mary"],
    ["/prayers/hail-mary?session=bad%20id", "/prayers/hail-mary"],
    ["/prayers/hail-mary?session=", "/prayers/hail-mary"],
    ["/admin?session=r1", "/"],
    // My Content's first page, from a cold start (stream D's notifications and links).
    ["/my-content", "/my-content"],
    ["/my-content?tab=praying", "/my-content"],
    ["/my-content?session=r1", "/my-content"],
    ["viafidei://my-content", "/my-content"],
    ["https://etviafidei.com/my-content", "/my-content"],
    // Any shared page keeps a reminder's session (the readings' and the Hours' too).
    ["/calendar?session=readings", "/calendar?session=readings"],
    ["/prayers/angelus?session=r1", "/prayers/angelus?session=r1"],
    ["/hours/morning?session=h-morning", "/hours/morning?session=h-morning"],
  ])("%s → %s", (input, route) => {
    expect(routeForIncoming(input)).toBe(route);
  });
});

describe("1.4: Profile's pages, under the website's addresses and the app's own", () => {
  it.each([
    "/profile",
    "/profile/settings",
    "/profile/settings/name",
    "/profile/settings/password",
    "/profile/settings/email",
    "/profile/account",
    "/profile/account/delete",
    "/profile/account/privacy",
    "/profile/account/terms",
    "/profile/goals",
    "/profile/goals/new",
    "/profile/goals/cmb1f0c2e0001",
    "/profile/goals/cmb1f0c2e0001/edit",
    "/profile/milestones",
    "/profile/milestones/new",
  ])("%s opens as itself, by a web address, the app's own and a notification's path", (page) => {
    expect(routeForIncoming(`https://etviafidei.com${page}`)).toBe(page);
    expect(routeForIncoming(`viafidei:/${page}`)).toBe(page);
    // Nothing is prayed there: a reminder's session is never put on it.
    expect(routeForIncoming(`${page}?session=r1&x=1#top`)).toBe(page);
    // Its own tab has it, whatever tab is open.
    expect(inOwningTab(page)).toBe(page === "/profile" ? page : `/(tabs)/(profile)${page}`);
  });

  it("every one of them is a page the app has", () => {
    for (const file of [
      "settings/index",
      "settings/name",
      "settings/password",
      "settings/email",
      "account/index",
      "account/delete",
      "account/privacy",
      "account/terms",
      "goals/index",
      "goals/new",
      "goals/[id]/index",
      "goals/[id]/edit",
      "milestones/index",
      "milestones/new",
    ]) {
      expect(
        existsSync(join(__dirname, "..", "app", "(tabs)", "(profile)", "profile", `${file}.tsx`)),
      ).toBe(true);
    }
  });

  it.each([
    // The website's pages that are somewhere else in the app.
    ["https://etviafidei.com/profile/goals/completed", "/profile/goals?list=completed"],
    ["https://etviafidei.com/profile/favorites", "/favorites"],
    ["https://etviafidei.com/profile/journal", "/saved/journals"],
    ["https://etviafidei.com/terms", "/profile/account/terms"],
    ["https://etviafidei.com/agreement", "/profile/account/terms"],
    ["https://etviafidei.com/privacy#part-2", "/profile/account/privacy"],
    ["https://etviafidei.com/account-deletion", "/profile/account"],
    // The account pages' addresses up to 1.3.
    ["viafidei://account", "/profile"],
    ["viafidei://account/name", "/profile/settings/name"],
    ["viafidei://account/password", "/profile/settings/password"],
    ["viafidei://account/verify-email", "/profile/settings/email"],
    ["viafidei://account/delete", "/profile/account/delete"],
    ["viafidei://account/agreement-text", "/profile/account/terms"],
    // A page Profile does not have is Profile; nothing a web link may open is.
    ["https://etviafidei.com/profile/edit", "/profile"],
    ["https://etviafidei.com/profile/goals/new/edit", "/profile"],
    ["https://etviafidei.com/profile/goals/completed/edit", "/profile"],
    ["https://etviafidei.com/profile/goals/%3Cscript%3E", "/profile"],
    ["https://etviafidei.com/profile/settings/../../admin", "/profile"],
    ["viafidei://account/sign-in", "/"],
    ["viafidei://account/agreement", "/"],
    ["https://etviafidei.com/constructor/x", "/"],
    ["https://evil.example/profile/settings", "/"],
  ])("%s → %s", (input, route) => {
    expect(routeForIncoming(input)).toBe(route);
  });
});

describe("item paths", () => {
  it("map every type to the website's path", () => {
    expect(pathForItem({ type: "prayer", slug: "hail-mary" })).toBe("/prayers/hail-mary");
    expect(pathForItem({ type: "apparition", slug: "fatima" })).toBe("/our-lady/fatima");
    expect(pathForItem({ type: "marian-title", slug: "star-of-the-sea" })).toBe(
      "/our-lady/star-of-the-sea",
    );
    expect(pathForItem({ type: "church-document", slug: "lumen-gentium" })).toBe(
      "/liturgy-history/lumen-gentium",
    );
    expect(pathForItem({ type: "spiritual-practice", slug: "lectio" })).toBe(
      "/spiritual-life/lectio",
    );
    expect(pathForItem({ type: "history-event", slug: "nicaea" })).toBeNull();
    // A list hands the row's title to the page, so its heading is named at once.
    expect(pathForItem({ type: "prayer", slug: "jesus-prayer", title: " The Jesus Prayer " })).toBe(
      "/prayers/jesus-prayer?title=The%20Jesus%20Prayer",
    );
    expect(pathForItem({ type: "prayer", slug: "x", title: "a".repeat(500) })).toBe(
      `/prayers/x?title=${"a".repeat(200)}`,
    );
  });

  /** What the website's own code says, so a kind of page added there is missed here at once. */
  const website = (file: string) => readFileSync(join(__dirname, "../../src/lib", file), "utf8");

  it("every kind of page the website sends has its page in the app: no row opens nothing", () => {
    const kinds = /export const API_TYPES = \[([^\]]+)\]/.exec(website("api-v1/types.ts"))![1]!;
    const types = [...kinds.matchAll(/"([a-z-]+)"/g)].map((m) => m[1] as ItemType);
    expect(types).toHaveLength(15);
    expect(types.filter((type) => pathForItem({ type, slug: "x" }) === null)).toEqual([]);
  });

  it("every link of the Church's history has its page; one that has none opens in the browser", () => {
    const timeline = website("content-shared/church-history/timeline.ts");
    const bases = [
      ...timeline.matchAll(/^export const DOCUMENT_ROUTE_BASE = "(\/[a-z-]+)"/gm),
      ...timeline.matchAll(/^ {2}(?:popes|saints|doctors|apparitions): "(\/[a-z-]+)"/gm),
    ].map((m) => m[1]!);
    expect(bases.sort()).toEqual([
      "/doctors",
      "/liturgy-history",
      "/our-lady",
      "/popes",
      "/saints",
    ]);
    for (const base of bases) {
      expect(pageForLink(`https://etviafidei.com${base}/a-page`)).toBe(`${base}/a-page`);
    }
    expect(pageForLink("https://etviafidei.com/miracles/lanciano")).toBeNull();
    expect(pageForLink("https://example.org/saints/saint-peter")).toBeNull();
  });
});

describe("what the apps send and say about sources", () => {
  it("every request names the app by X-Client, the marker the server reads (never x-vf-app)", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { clientHeaders } = require("@/api/index") as typeof import("@/api/index");
    const h = clientHeaders();
    expect(h["X-Client"]).toMatch(/^viafidei-(ios|android)\/[0-9A-Za-z.]+$/);
    expect(Object.keys(h).map((k) => k.toLowerCase())).not.toContain("x-vf-app");
  });

  it("a source is one sentence: its site is left out when it is the title, no doubled stops", () => {
    const base = {
      key: "k",
      titleLang: null,
      author: null,
      edition: null,
      publisher: null,
      year: null,
      licence: { key: "facts", label: "Facts and references only", url: null },
      credit: null,
      note: null,
    };
    expect(sourceLabel({ ...base, title: "andina.pe", url: "https://andina.pe/" })).toBe(
      "andina.pe",
    );
    expect(
      sourceLabel({
        ...base,
        title: "Liturgical Calendar API",
        author: "John Romano D'Orazio",
        note: "Dates and ranks of celebrations.",
        url: "https://litcal.johnromanodorazio.com/",
      }),
    ).toBe(
      "Liturgical Calendar API. John Romano D'Orazio. Dates and ranks of celebrations. litcal.johnromanodorazio.com",
    );
  });
});

describe("1.2: every link the app claims opens in Explore", () => {
  it.each([...LINK_PATH_PREFIXES])("https://etviafidei.com%s… opens inside Explore", (prefix) => {
    const route = inOwningTab(routeForIncoming(`https://etviafidei.com${prefix}some-page`));
    // Parishes too: they are Explore's, under Sacraments, as on the website (E7).
    expect(route.startsWith(`/(tabs)/(explore)${prefix}`)).toBe(true);
  });

  it("the verify-email link stays the root screen, over the tabs (or the first-open screens)", () => {
    expect(inOwningTab(routeForIncoming(`https://etviafidei.com${VERIFY_EMAIL_PATH}`))).toBe(
      "/verify-email",
    );
  });
});

describe("1.4: the ways out of the app", () => {
  it.each([
    ["https://etviafidei.com", "https://etviafidei.com/?app=1"],
    ["https://etviafidei.com/download", "https://etviafidei.com/download?app=1"],
    ["https://WWW.EtViaFidei.com/sources", "https://WWW.EtViaFidei.com/sources?app=1"],
    [
      "https://etviafidei.com/sources?letter=R&app=2#r",
      "https://etviafidei.com/sources?app=1&letter=R&app=2#r",
    ],
    ["https://etviafidei.com/support?", "https://etviafidei.com/support?app=1"],
  ])("a page of the website is opened as the app's: %s → %s", (url, opened) => {
    expect(asTheAppOpens(url)).toBe(opened);
    // The website reads its first `app` (its middleware's isAppContext).
    expect(new URLSearchParams(opened.split("#")[0]!.split("?")[1]).get("app")).toBe("1");
    expect(asTheAppOpens(opened)).toBe(opened);
  });

  it.each([
    "https://example.org/prayers?letter=R#r",
    "https://etviafidei.com.example/terms",
    "https://notetviafidei.com/terms",
    "https://example.org/?next=https://etviafidei.com/terms",
    "http://etviafidei.com/terms",
    "mailto:support@averentium.com",
  ])("any other address goes as it is: %s", (url) => {
    expect(asTheAppOpens(url)).toBe(url);
  });

  it("openExternal opens it so", () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    expect(openExternal("https://etviafidei.com/terms")).toBe(true);
    expect(openExternal("https://example.org/page")).toBe(true);
    expect(open.mock.calls).toEqual([
      ["https://etviafidei.com/terms?app=1"],
      ["https://example.org/page"],
    ]);
    open.mockRestore();
  });

  it("openExternal opens web pages, https and http, and nothing else", () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const pages = [
      "https://www.vatican.va/archive/hist_councils/ii_vatican_council/index.htm",
      // Two official texts have no other address.
      "http://mjp.univ-perp.fr/traites/1493bulle.htm",
      "HTTP://example.org",
      "https://example.org?a=1#b",
    ];
    for (const page of pages) expect(openExternal(page)).toBe(true);
    expect(open.mock.calls).toEqual(pages.map((page) => [page]));
    for (const other of [
      null,
      "",
      "javascript:alert(1)",
      "tel:123",
      "mailto:a@example.org",
      "file:///etc/passwd",
      "intent://example.org#Intent;scheme=http;end",
      "viafidei://prayers/hail-mary",
      "httpx://example.org",
      "http:example.org",
      "http://",
      "https://exam ple.org",
      "www.example.org",
    ]) {
      expect(openExternal(other)).toBe(false);
    }
    expect(open).toHaveBeenCalledTimes(pages.length);
    open.mockRestore();
  });

  const ROOT = join(__dirname, "..");
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const file = join(dir, name);
      if (statSync(file).isDirectory()) return files(file);
      return /\.tsx?$/.test(name) ? [file] : [];
    });
  /** The app's files whose code (not their comments) has `what`, by their path in mobile/. */
  const holding = (what: RegExp): string[] =>
    [...files(join(ROOT, "app")), ...files(join(ROOT, "src"))]
      .filter((file) =>
        readFileSync(file, "utf8")
          .split("\n")
          .some((line) => !/^\s*(?:\*|\/\/|\/\*)/.test(line) && what.test(line)),
      )
      .map((file) => relative(ROOT, file))
      .sort();

  it("there are three, and none of them is for a page the app has itself", () => {
    expect(holding(/\bopenURL\(/)).toEqual([
      // Support's address, in the phone's email app.
      "app/(tabs)/(explore,parish,content,profile)/support.tsx",
      // A link on a parish's own website, and that website in the browser.
      "src/parish/openOutside.ts",
      // openExternal: an official text, a source and its licence, Maps.
      "src/routes/links.ts",
    ]);
    // No browser inside the app; the one web view is the chosen parish's website.
    expect(holding(/WebBrowser|openBrowserAsync|openAuthSession/)).toEqual([]);
    expect(holding(/<WebView\b/)).toEqual(["src/parish/ParishWebView.tsx"]);
  });

  it("the website's address is written to be shared or to ask the API, never to be opened", () => {
    expect(holding(/https:\/\/(?:www\.)?etviafidei\.com/)).toEqual([
      // Share Via Fidei: the page that gives the app.
      "app/(tabs)/(profile)/profile/settings/index.tsx",
      // The API's own address.
      "src/api/baseUrl.ts",
      // Share, on a page: its public address, for somebody else.
      "src/components/ItemActions.tsx",
      // My Parish as the API describes a parish, its public address with it (nothing opens it).
      "src/store/settings.ts",
    ]);
  });
});
