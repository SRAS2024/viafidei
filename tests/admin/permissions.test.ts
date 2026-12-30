import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ACTIVE_CASES } from "./active-for-cases";
import { activeForLabel } from "@/lib/admin/active-for";
import {
  countFor,
  currentHref,
  inSupportArea,
  NAV_TREE,
  sidebarFor,
  sidebarPages,
} from "@/lib/admin/nav-tree";
import {
  ADMIN_PERMISSIONS,
  allows,
  can,
  PAGE_PERMISSIONS,
  pagesFor,
  refusalFor,
  rolesWith,
} from "@/lib/admin/permissions";

const PAGES_DIR = path.join(process.cwd(), "src", "app", "admin");

describe("what each role may do", () => {
  it("gives the Super Admin everything and an Admin everything but Admin Users", () => {
    for (const permission of ADMIN_PERMISSIONS) {
      expect(can("SUPER_ADMIN", permission)).toBe(true);
      expect(can("ADMIN", permission)).toBe(permission !== "admins.manage");
    }
  });

  it("gives a Support Admin accounts, support and their own sign-in, and nothing else", () => {
    expect(ADMIN_PERMISSIONS.filter((permission) => can("SUPPORT", permission)).sort()).toEqual([
      "accounts.read",
      "accounts.reset_link.send",
      "accounts.suspend",
      "me.manage",
      "moderation.lift",
      "moderation.read",
      "overview.read",
      "search.use",
      "support.read",
      "support.write",
    ]);
  });

  it("refuses a Support Admin wherever no permission is named, and any unknown role or permission", () => {
    expect(allows("SUPER_ADMIN", undefined)).toBe(true);
    expect(allows("ADMIN", undefined)).toBe(true);
    expect(allows("SUPPORT", undefined)).toBe(false);
    expect(allows("OWNER", undefined)).toBe(false);
    expect(can(null, "me.manage")).toBe(false);
    expect(can("ADMIN", "toString")).toBe(false);
  });

  it("says what a role is missing and who can help", () => {
    expect(refusalFor("SUPPORT", "finance.read")).toBe(
      "The Support Admin role does not include reading donations and finances. Ask the Super Admin if you need it.",
    );
    expect(refusalFor("ADMIN", "admins.manage")).toMatch(/Only the Super Admin can do that\.$/);
    expect(rolesWith("admins.manage")).toEqual(["SUPER_ADMIN"]);
  });
});

describe("the page table", () => {
  const pages: string[] = [];
  (function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "page.tsx") pages.push(full);
    }
  })(PAGES_DIR);

  it("names every page that asks for a permission, with the one it asks for", () => {
    const wrong: string[] = [];
    for (const file of pages) {
      const asked = /requireAdminPage\(\s*(?:"([^"]+)"|null)/.exec(fs.readFileSync(file, "utf8"));
      if (!asked) continue;
      const route = `/admin/${path.relative(PAGES_DIR, path.dirname(file))}`.replace(/\/$/, "");
      if (!asked[1] || PAGE_PERMISSIONS[route] !== asked[1]) wrong.push(`${route} ${asked[1]}`);
    }
    expect(wrong).toEqual([]);
  });

  it("covers every link in the sidebar", () => {
    const links = NAV_TREE.flatMap((group) => group.links.map((link) => link.href));
    expect(links.filter((href) => !(href in PAGE_PERMISSIONS))).toEqual([]);
    expect(new Set(links).size).toBe(links.length);
  });
});

describe("the sidebar", () => {
  const labels = (role: string) => sidebarFor(role, pagesFor(role)).map((group) => group.label);

  it("draws each role its own sections", () => {
    expect(labels("SUPER_ADMIN")).toEqual([
      "Dashboard",
      "Accounts",
      "Support",
      "Finances",
      "Content",
      "Legal",
      "System",
      "Admin Users",
    ]);
    expect(labels("ADMIN")).not.toContain("Admin Users");
    expect(labels("SUPPORT")).toEqual(["Dashboard", "Accounts", "Support"]);
    const support = sidebarPages(sidebarFor("SUPPORT", pagesFor("SUPPORT")));
    expect(support.has("/admin/finance")).toBe(false);
    expect(labels("nobody")).toEqual([]);
  });

  it("marks the closest page, also for pages kept at an older address", () => {
    expect(currentHref("/admin")).toBe("/admin");
    expect(currentHref("/admin/checklist/janitor/edits")).toBe("/admin/checklist/janitor/edits");
    expect(currentHref("/admin/checklist/item/abc")).toBe("/admin/checklist");
    expect(currentHref("/admin/admins/abc")).toBe("/admin/admins");
    expect(currentHref("/admin/users")).toBe("/admin/accounts");
    expect(currentHref("/admin/logs/admin")).toBe("/admin/audit");
    expect(currentHref("/admin/forbidden")).toBeNull();
    expect(currentHref("/admin/finance/unknown")).toBeNull();
  });

  it("knows the Support area, and says a queue only when it has one", () => {
    expect(inSupportArea("/admin/support/1042")).toBe(true);
    expect(inSupportArea("/admin/supporters")).toBe(false);
    expect(countFor("/admin/support", { supportQueue: 3 })?.spoken).toBe(", 3 in queue");
    expect(countFor("/admin/support", { supportQueue: 0 })).toBeNull();
    expect(countFor("/admin/support", { supportQueue: null })).toBeNull();
    expect(countFor("/admin/finance", { supportQueue: 3 })).toBeNull();
  });
});

describe("how long an admin has been active", () => {
  it.each(ACTIVE_CASES)("%s to %s is %s", (since, now, label) => {
    expect(activeForLabel(new Date(since), new Date(now))).toContain(label);
  });
});
