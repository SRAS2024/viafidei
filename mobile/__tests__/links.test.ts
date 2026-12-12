import { existsSync } from "node:fs";
import { join } from "node:path";

import { sourceLabel } from "@/components/Sources";
import { pathForItem, routeForIncoming } from "@/routes/links";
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
