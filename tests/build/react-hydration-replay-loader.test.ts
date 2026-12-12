import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const LOADER = path.resolve(__dirname, "../../scripts/webpack/react-hydration-replay-loader.js");
const putHydrationBack: (source: string) => string = require(LOADER);
const recordRenderPhasePing: (source: string) => string = require("../../scripts/webpack/react-lost-ping-loader.js");
const nextConfig = require("../../next.config.js");

const COMPILED = path.dirname(require.resolve("next/dist/compiled/react-dom/package.json"));
const BUILDS = [
  "cjs/react-dom-client.production.js",
  "cjs/react-dom-client.development.js",
  "cjs/react-dom-profiling.profiling.js",
  "cjs/react-dom-profiling.development.js",
];
const build = (name: string) => readFileSync(path.join(COMPILED, name), "utf8");

/** Loads a page whose header is cut into rows, the last of them late. */
function load(...args: string[]): string {
  const fixture = path.join(__dirname, "react-hydration-replay.fixture.cjs");
  return execFileSync(process.execPath, [fixture, ...args], { encoding: "utf8" }).trim();
}

describe("the mending of React's place in a page that is still loading", () => {
  it.each([[[]], [["--head"]]])("is still needed: React as shipped draws it again %j", (args) => {
    // If this fails, Next has taken a React without the fault. Delete the loader, its rule
    // in next.config.js and these tests.
    expect(load(...args)).toMatch(/^DRAWN AGAIN .*#418/);
  });

  it.each([[[]], [["--head"]]])("lets the same page be taken over %j", (args) => {
    expect(load(...args, "--through-loader")).toBe("TAKEN OVER");
  });

  it("changes every build of React that a site build can use, in the one place", () => {
    for (const name of BUILDS) {
      const source = build(name);
      const mended = putHydrationBack(source);
      const calls = mended.match(/putHydrationBack\(current, (next|unitOfWork)\),\s*unwindInterruptedWork\(/g);
      expect(calls, name).toHaveLength(1);
      // One function and one call, and nothing else moves.
      expect(mended.length - source.length, name).toBeLessThan(700);
      expect(putHydrationBack(mended), name).toBe(mended);
    }
  });

  it("goes together with the other change to the same file, in either order", () => {
    for (const name of BUILDS) {
      const one = putHydrationBack(recordRenderPhasePing(build(name)));
      const other = recordRenderPhasePing(putHydrationBack(build(name)));
      expect(one, name).toBe(other);
    }
  });

  it("fails the build on a React it does not recognise", () => {
    expect(() => putHydrationBack("function replaySuspendedUnitOfWork(unitOfWork) {}")).toThrow(
      /react-hydration-replay-loader/,
    );
    const renamed = build(BUILDS[0]!).replaceAll("popToNextHostParent", "popToHostParent");
    expect(() => putHydrationBack(renamed)).toThrow(/react-hydration-replay-loader/);
  });

  it("is applied to the file the client build really uses", () => {
    const config = { module: { rules: [] as { test: RegExp; use: string }[] } };
    nextConfig.webpack(config);
    const uses = (file: string) =>
      config.module.rules.filter((r) => r.test.test(path.join(COMPILED, file))).map((r) => r.use);
    expect(uses("cjs/react-dom-client.production.js")).toContain(LOADER);
    expect(uses("cjs/react-dom-server.browser.production.js")).not.toContain(LOADER);
  });
});
