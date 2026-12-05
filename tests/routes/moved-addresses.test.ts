import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Addresses the site has moved keep working (owner's item 24): each old address is
 * answered with a permanent redirect before anything streams, to a page that exists.
 */
const require = createRequire(import.meta.url);
const ROOT = path.resolve(__dirname, "..", "..");
const config = require(path.join(ROOT, "next.config.js")) as {
  redirects: () => Promise<Array<{ source: string; destination: string; permanent: boolean }>>;
};

function pageExists(route: string): boolean {
  const dir = path.join(ROOT, "src", "app", ...route.split("?")[0]!.split("/").filter(Boolean));
  try {
    return readdirSync(dir, { withFileTypes: true }).some(
      (entry) =>
        entry.name === "page.tsx" ||
        (entry.isDirectory() &&
          entry.name.startsWith("(") &&
          readdirSync(path.join(dir, entry.name)).includes("page.tsx")),
    );
  } catch {
    return false;
  }
}

describe("moved addresses", () => {
  it.each([
    ["/liturgy-history", "/history"],
    ["/liturgy-history/timeline", "/history"],
    ["/profile/prayers", "/profile/favorites?type=PRAYER"],
    ["/profile/saints", "/profile/favorites?type=SAINT"],
    ["/profile/apparitions", "/profile/favorites?type=APPARITION"],
    ["/profile/devotions", "/profile/favorites?type=DEVOTION"],
    ["/profile/parishes", "/profile/favorites?type=PARISH"],
    ["/spiritual-guidance", "/our-lady"],
  ])("sends %s on to %s, permanently", async (source, destination) => {
    const redirects = await config.redirects();
    const rule = redirects.find((r) => r.source === source);
    expect(rule).toEqual({ source, destination, permanent: true });
    expect(pageExists(destination)).toBe(true);
  });

  it("leaves every entry of the old Liturgy & History at its own address", async () => {
    const redirects = await config.redirects();
    expect(redirects.some((r) => r.source.startsWith("/liturgy-history/:"))).toBe(false);
  });
});
