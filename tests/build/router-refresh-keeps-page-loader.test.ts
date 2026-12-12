/**
 * @vitest-environment jsdom
 */
import { existsSync, readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";

import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}) }));

import { REFRESH_LOST } from "@/app/profile/ReadAgain";

const require = createRequire(import.meta.url);
const refreshKeepsPage: (source: string) => string = require("../../scripts/webpack/router-refresh-keeps-page-loader.js");
const nextConfig = require("../../next.config.js");

const NEXT = path.dirname(require.resolve("next/package.json"));
const ROUTER = "client/components/router-reducer";
const files = (dist: string) =>
  ["fetch-server-response.js", "reducers/refresh-reducer.js"].map((file) =>
    path.join(NEXT, dist, ROUTER, file),
  );
const BUILDS = [...files("dist"), ...files("dist/esm")];
const [FETCH, REDUCER] = files("dist") as [string, string];

type State = { pushRef: { mpaNavigation: boolean } };
type Refresh = (state: object, action: object) => Promise<State>;

// What reads a page out of an answer needs a webpack build around it. No answer below is one.
const node = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = node._load;
node._load = (id, ...rest) =>
  id.startsWith("react-server-dom-webpack/") ? {} : load(id, ...rest);
afterAll(() => {
  node._load = load;
});

/** Next's own reducer, from its files as shipped, or as the site's build changes them. */
function nextsRefresh(change: (source: string) => string): Refresh {
  const run = (file: string, replace: Record<string, unknown> = {}) => {
    const own = createRequire(file);
    const made = { exports: {} as Record<string, unknown> };
    // eslint-disable-next-line no-new-func -- the file itself, not a copy of it
    new Function("module", "exports", "require", change(readFileSync(file, "utf8")))(
      made,
      made.exports,
      (id: string) => replace[id] ?? own(id),
    );
    return made.exports;
  };
  return run(REDUCER, { "../fetch-server-response": run(FETCH) }).refreshReducer as Refresh;
}

const onGoals = () => ({
  tree: ["", { children: ["profile", { children: ["goals", { children: ["__PAGE__", {}] }] }] }],
  cache: {},
  prefetchCache: new Map(),
  pushRef: { pendingPush: false, mpaNavigation: false, preserveCustomHistoryState: false },
  focusAndScrollRef: { apply: false, onlyHashChange: false, hashFragment: null, segmentPaths: [] },
  canonicalUrl: "/profile/goals",
  nextUrl: "/profile/goals",
});
const REFRESH = { type: "refresh", origin: "https://etviafidei.com" };

/** How the page is after a refresh was answered so, and how often the window heard it was lost. */
async function refreshed(refresh: Refresh, answer: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(answer));
  vi.spyOn(console, "error").mockImplementation(() => {});
  const heard = vi.fn();
  window.addEventListener(REFRESH_LOST, heard);
  const before = onGoals();
  const after = await refresh(before, REFRESH);
  window.removeEventListener(REFRESH_LOST, heard);
  return {
    asItWas: after === (before as unknown),
    loadedAnew: after.pushRef.mpaNavigation,
    heard: heard.mock.calls.length,
  };
}

const NO_ANSWER = async (): Promise<Response> => {
  throw new TypeError("Load failed");
};
const answered = (status: number) => async () =>
  new Response("<!doctype html>", { status, headers: { "content-type": "text/html" } });

const LEFT_ALONE = { asItWas: true, loadedAnew: false, heard: 1 };
const LOADED_ANEW = { asItWas: false, loadedAnew: true, heard: 0 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the rule that lets a lost refresh leave the page alone", () => {
  it("is needed: Next loads the page anew when a refresh gets no answer", async () => {
    // If this fails, Next has changed it. On a production build in Safari, change a goal on a
    // slow line and go to another address at once: if you get there, delete the loader, its
    // rule in next.config.js and this file.
    const refresh = nextsRefresh((source) => source);
    expect(await refreshed(refresh, NO_ANSWER)).toEqual(LOADED_ANEW);
    expect(await refreshed(refresh, answered(502))).toEqual(LOADED_ANEW);
  });

  it.each([
    ["no answer came", NO_ANSWER],
    ["the server has failed", answered(500)],
    ["the server is starting anew", answered(502)],
  ])("leaves it, and says so, when %s", async (_, answer) => {
    expect(await refreshed(nextsRefresh(refreshKeepsPage), answer)).toEqual(LEFT_ALONE);
  });

  it.each([
    ["the page is gone", answered(404)],
    ["what came is a whole page", answered(200)],
  ])("loads it anew as before when %s", async (_, answer) => {
    expect(await refreshed(nextsRefresh(refreshKeepsPage), answer)).toEqual(LOADED_ANEW);
  });

  it.each(BUILDS)("changes each file once: %s", (file) => {
    const source = readFileSync(file, "utf8");
    const once = refreshKeepsPage(source);
    expect(once).not.toBe(source);
    expect(refreshKeepsPage(once)).toBe(once);
  });

  it("fails the build on a router it does not know, rather than quietly doing nothing", () => {
    expect(() => refreshKeepsPage("export function refreshReducer() {}")).toThrow(
      /is not one it knows/,
    );
    const renamed = readFileSync(REDUCER, "utf8").replace("async (param)=>{", "async (answer)=>{");
    expect(() => refreshKeepsPage(renamed)).toThrow(/is not one it knows/);
  });

  it("is wired to the files a site build really uses", () => {
    const config = { module: { rules: [] as Array<{ test: RegExp; use: string }> } };
    nextConfig.webpack(config);
    const rule = config.module.rules.find((r) => r.use.includes("router-refresh-keeps-page"))!;
    expect(existsSync(rule.use)).toBe(true);
    for (const file of BUILDS) expect(rule.test.test(file), file).toBe(true);
    for (const file of ["navigate-reducer.js", "hmr-refresh-reducer.js"]) {
      expect(rule.test.test(path.join(NEXT, "dist", ROUTER, "reducers", file))).toBe(false);
    }
  });
});
