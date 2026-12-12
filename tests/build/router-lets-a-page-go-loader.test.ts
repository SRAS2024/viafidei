/**
 * @vitest-environment jsdom
 */
import { existsSync, readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
const letsAPageGo: (source: string) => string = require("../../scripts/webpack/router-lets-a-page-go-loader.js");
const marksNoAnswer: (source: string) => string = require("../../scripts/webpack/router-refresh-keeps-page-loader.js");
const nextConfig = require("../../next.config.js");

const NEXT = path.dirname(require.resolve("next/package.json"));
const ROUTER = "dist/client/components/router-reducer";
const REQUEST = path.join(NEXT, ROUTER, "fetch-server-response.js");
const KEPT = path.join(NEXT, ROUTER, "prefetch-cache-utils.js");
const files = (dist: string) =>
  [
    "layout-router.js",
    "router-reducer/reducers/server-patch-reducer.js",
    "router-reducer/reducers/navigate-reducer.js",
  ].map((file) => path.join(NEXT, dist, "client/components", file));
const BUILDS = [...files("dist"), ...files("dist/esm")];
const [, PLACES, NAVIGATES] = files("dist") as [string, string, string];
const SHOWS = files("dist/esm")[0]!;

type Change = (source: string) => string;
const asShipped: Change = (source) => source;

type State = { pushRef: { mpaNavigation: boolean }; canonicalUrl: string; tree: unknown };
type Functions = Record<string, (...given: any[]) => any>;

// What reads a page out of an answer needs a webpack build around it. No answer below is one.
const node = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = node._load;
node._load = (id, ...rest) =>
  id.startsWith("react-server-dom-webpack/") ? {} : load(id, ...rest);
afterAll(() => {
  node._load = load;
});

/** What one of Next's own files gives, as shipped or as the site's build changes it. */
function nexts(file: string, change: Change, replace: Record<string, Functions> = {}): Functions {
  const own = createRequire(file);
  const made = { exports: {} as Functions };
  // eslint-disable-next-line no-new-func -- the file itself, not a copy of it
  new Function("module", "exports", "require", change(readFileSync(file, "utf8")))(
    made,
    made.exports,
    (id: string) => replace[id] ?? own(id),
  );
  return made.exports;
}

const SAINT = ["slug", "saint-joseph", "d"];
const saints = (below: unknown, ...marks: unknown[]) => [
  "",
  { children: ["saints", { children: below }, ...marks] },
  null,
  null,
  true, // the site's one root layout
];
const LIST = saints(["(list)", { children: ["__PAGE__", {}] }]);
const SECOND_PAGE = saints(["(list)", { children: ['__PAGE__?{"page":"2"}', {}] }]);
const THE_SAINT = saints([SAINT, { children: ["__PAGE__", {}] }]);
const ADDRESS = "https://etviafidei.com/saints/saint-joseph";

const at = (tree: unknown) => ({
  tree,
  cache: {},
  prefetchCache: new Map(),
  pushRef: { pendingPush: false, mpaNavigation: false, preserveCustomHistoryState: false },
  focusAndScrollRef: { apply: false, onlyHashChange: false, hashFragment: null, segmentPaths: [] },
  canonicalUrl: "/saints",
  nextUrl: "/saints",
});

const NO_ANSWER = async (): Promise<Response> => {
  throw new TypeError("Load failed");
};
const answered = (status: number) => async () =>
  new Response("<!doctype html>", { status, headers: { "content-type": "text/html" } });

let requests: ReturnType<typeof vi.fn>;
/** Each request from now on is answered like this. */
const answersAre = (answer: () => Promise<Response>) => requests.mockImplementation(answer);

beforeEach(() => {
  vi.useFakeTimers();
  requests = vi.fn(NO_ANSWER);
  vi.stubGlobal("fetch", requests);
  vi.stubGlobal("location", new URL("https://etviafidei.com/saints"));
  vi.stubGlobal("crypto", {}); // a digest takes real time, and the clock here is not real
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("what comes for a page that the reader has left", () => {
  /** What the router does when `flightData` comes for the page `asked` and the reader is at `tree`. */
  function comes(
    change: Change,
    { asked, tree, flightData }: { asked: unknown; tree: unknown; flightData: unknown },
  ) {
    const before = at(tree);
    const after: State = nexts(PLACES, change).serverPatchReducer!(before, {
      type: "server-patch",
      previousTree: asked,
      serverResponse: { flightData },
      navigatedAt: 0,
    });
    if (after === (before as unknown)) return "nothing";
    if (after.pushRef.mpaNavigation) return `loads ${after.canonicalUrl}`;
    return JSON.stringify(after.tree).includes("saint-joseph")
      ? "shows the saint"
      : "shows the list";
  }

  /** The request for the saint's page failed while the reader was back at the list. */
  const FAILED = { asked: THE_SAINT, tree: LIST, flightData: ADDRESS };
  /** The list, asked for by Back after a reload, came when the reader was at the saint again. */
  const THE_LIST_CAME = {
    asked: LIST,
    tree: THE_SAINT,
    flightData: [
      {
        segmentPath: ["children", "saints", "children", "(list)"],
        tree: ["(list)", { children: ["__PAGE__", {}] }],
        seedData: null,
        head: null,
      },
    ],
  };

  it("is needed: Next loads it, or shows it at the address of the page gone to", () => {
    // If this fails, Next has changed it. Run e2e/slow-line.spec.ts on a production build in
    // Safari's engine without the loader: if it holds, delete the loader, its rule in
    // next.config.js and this file.
    expect(comes(asShipped, FAILED)).toBe(`loads ${ADDRESS}`);
    expect(comes(asShipped, THE_LIST_CAME)).toBe("shows the list");
  });

  it("changes nothing", () => {
    expect(comes(letsAPageGo, FAILED)).toBe("nothing");
    expect(comes(letsAPageGo, THE_LIST_CAME)).toBe("nothing");
    // Another page of the same list is another page.
    expect(comes(letsAPageGo, { ...FAILED, asked: SECOND_PAGE })).toBe("nothing");
  });

  it("is put in its place, or loaded by the browser, while the reader is there", () => {
    expect(comes(letsAPageGo, { ...FAILED, tree: THE_SAINT })).toBe(`loads ${ADDRESS}`);
    expect(comes(letsAPageGo, { ...THE_LIST_CAME, tree: LIST })).toBe("shows the list");
    // Back and Forward bring a copy of the tree, and a refresh leaves its marks in it.
    const returned = saints([SAINT, { children: ["__PAGE__", {}, "/x", "refresh"] }], null, null);
    expect(comes(letsAPageGo, { ...FAILED, tree: returned })).toBe(`loads ${ADDRESS}`);
  });
});

// Both ways a page is asked for, with Next's own request as the rule for a refresh marks it.

/** A link to the saint pressed on the list. */
function aLink(change: Change) {
  const kept = nexts(KEPT, asShipped, { "./fetch-server-response": nexts(REQUEST, marksNoAnswer) });
  const { navigateReducer } = nexts(NAVIGATES, change, { "../prefetch-cache-utils": kept });
  const state = at(LIST);
  const url = new URL(ADDRESS);
  let loads = "";
  return {
    ask() {
      const pressed = { type: "navigate", url, navigateType: "push", shouldScroll: true };
      void Promise.resolve(navigateReducer!(state, pressed)).then((after: State) => {
        loads = after.pushRef.mpaNavigation ? after.canonicalUrl : "nothing";
      });
    },
    prefetch() {
      const { tree, prefetchCache, nextUrl } = state;
      kept.getOrCreatePrefetchCacheEntry!({ url, tree, prefetchCache, nextUrl, kind: "auto" });
    },
    loads: () => loads,
  };
}

/** The saint's page on show, with its content missing. */
function aPlaceholder(change: Change) {
  const lines = change(readFileSync(SHOWS, "utf8"));
  const asks = lines.match(
    /let lazyData = cacheNode\.lazyData;[\s\S]*?use\(lazyData\);\s*\}/,
  )![0];
  const helpers = lines.match(/\nfunction worthAsking[\s\S]*$/)?.[0] ?? "";
  const cacheNode = { lazyData: null };
  let loads = "";
  return {
    ask(fullTree: unknown = THE_SAINT) {
      const given = {
        cacheNode,
        fullTree,
        url: "/saints/saint-joseph",
        segmentPath: [],
        context: {},
        walkAddRefetch: (_: unknown, tree: unknown) => tree,
        hasInterceptionRouteInCurrentTree: () => false,
        fetchServerResponse: nexts(REQUEST, marksNoAnswer).fetchServerResponse,
        startTransition: (run: () => void) => run(),
        dispatchAppRouterAction: (action: {
          previousTree: unknown;
          serverResponse: { flightData: string };
        }) => {
          expect(action.previousTree).toBe(fullTree);
          loads = action.serverResponse.flightData;
        },
        ACTION_SERVER_PATCH: "server-patch",
        use: () => {},
      };
      // eslint-disable-next-line no-new-func -- the lines themselves, not a copy of them
      new Function(...Object.keys(given), `${asks}${helpers}`)(...Object.values(given));
    },
    loads: () => loads,
  };
}

describe.each([
  ["a link to a page", aLink],
  ["a page on show whose content is missing", aPlaceholder],
])("%s", (_, askedBy) => {
  it("is needed: Next sends the browser there as soon as one request has failed", async () => {
    const page = askedBy(asShipped);
    page.ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(page.loads()).toBe(ADDRESS);
    expect(requests).toHaveBeenCalledTimes(1);
  });

  it("asks each second while no answer comes, and sends the browser there after eight", async () => {
    const page = askedBy(letsAPageGo);
    page.ask();
    for (let second = 0; second < 8; second += 1) {
      await vi.advanceTimersByTimeAsync(second === 0 ? 0 : 1_000);
      expect(requests).toHaveBeenCalledTimes(second + 1);
      expect(page.loads()).toBe("");
    }
    await vi.advanceTimersByTimeAsync(1_000);
    expect(requests).toHaveBeenCalledTimes(9);
    expect(page.loads()).toBe(ADDRESS);
    for (const [url, { headers }] of requests.mock.calls) {
      expect(String(url)).toContain(ADDRESS);
      expect(headers).not.toHaveProperty("next-router-prefetch");
    }
  });

  it.each([
    ["there is no connection", NO_ANSWER, false],
    ["the server says that it has failed", answered(503), true],
  ])("asks only once more where %s", async (_, answer, onLine) => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(onLine);
    answersAre(answer);
    const page = askedBy(letsAPageGo);
    page.ask();
    await vi.advanceTimersByTimeAsync(999);
    expect(requests).toHaveBeenCalledTimes(1);
    expect(page.loads()).toBe("");
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveBeenCalledTimes(2);
    expect(page.loads()).toBe(ADDRESS);
  });

  it("sends the browser there at once for an answer that is no page", async () => {
    answersAre(answered(404));
    const page = askedBy(letsAPageGo);
    page.ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(requests).toHaveBeenCalledTimes(1);
    expect(page.loads()).toBe(ADDRESS);
  });

  it("does not wait longer when the request took its time to fail", async () => {
    answersAre(async () => {
      await new Promise((go) => setTimeout(go, 5_000));
      return NO_ANSWER();
    });
    askedBy(letsAPageGo).ask();
    await vi.advanceTimersByTimeAsync(4_999);
    expect(requests).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10);
    expect(requests).toHaveBeenCalledTimes(2);
  });
});

describe("a link whose page was asked for before the press", () => {
  it("asks for it at once when that request had failed, and as patiently", async () => {
    const page = aLink(letsAPageGo);
    page.prefetch();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requests).toHaveBeenCalledTimes(1);
    page.ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(requests).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(7_999);
    expect(page.loads()).toBe("");
    await vi.advanceTimersByTimeAsync(1);
    expect(page.loads()).toBe(ADDRESS);
  });
});

describe("a page whose content was thrown away because it came too late", () => {
  it.each([
    ["is not asked for again as Next ships it, and never comes", asShipped, 1],
    ["is asked for anew when the reader returns to it", letsAPageGo, 2],
  ])("%s", async (_, change, whenReturned) => {
    const page = aPlaceholder(change);
    page.ask(THE_SAINT);
    page.ask(THE_SAINT);
    await vi.advanceTimersByTimeAsync(0);
    expect(requests).toHaveBeenCalledTimes(1);
    page.ask(structuredClone(THE_SAINT)); // what Forward brings out of the history entry
    await vi.advanceTimersByTimeAsync(0);
    expect(requests).toHaveBeenCalledTimes(whenReturned);
  });
});

describe("the rule", () => {
  it.each(BUILDS)("changes each file once: %s", (file) => {
    const source = readFileSync(file, "utf8");
    const once = letsAPageGo(source);
    expect(once).not.toBe(source);
    expect(letsAPageGo(once)).toBe(once);
  });

  it("fails the build on a router it does not know, rather than quietly doing nothing", () => {
    for (const file of BUILDS) {
      const renamed = readFileSync(file, "utf8")
        .replaceAll("lazyData === null", "!lazyData")
        .replaceAll("typeof flightData === 'string'", "isAddress(flightData)");
      expect(() => letsAPageGo(renamed), file).toThrow(/is not one it knows/);
    }
  });

  it("is wired to the files a site build really uses", () => {
    const config = { module: { rules: [] as Array<{ test: RegExp; use: string }> } };
    nextConfig.webpack(config);
    const rule = config.module.rules.find((r) => r.use.includes("router-lets-a-page-go"))!;
    expect(existsSync(rule.use)).toBe(true);
    for (const file of BUILDS) expect(rule.test.test(file), file).toBe(true);
    for (const file of ["router-reducer/reducers/refresh-reducer.js", "app-router.js"]) {
      expect(rule.test.test(path.join(NEXT, "dist/client/components", file))).toBe(false);
    }
  });
});
