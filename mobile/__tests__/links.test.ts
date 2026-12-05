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
  ])("%s opens Today, nothing else", (input) => {
    expect(routeForIncoming(input)).toBe("/");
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

describe("1.1: every link the app claims opens in its tab", () => {
  it.each([...LINK_PATH_PREFIXES])("https://etviafidei.com%s… opens inside its tab", (prefix) => {
    const route = inOwningTab(routeForIncoming(`https://etviafidei.com${prefix}some-page`));
    const tab = prefix === "/parishes/" ? "(parish)" : "(prayers)";
    expect(route.startsWith(`/(tabs)/${tab}${prefix}`)).toBe(true);
  });

  it("the verify-email link stays the root screen, over the tabs (or the first-open screens)", () => {
    expect(inOwningTab(routeForIncoming(`https://etviafidei.com${VERIFY_EMAIL_PATH}`))).toBe(
      "/verify-email",
    );
  });
});
