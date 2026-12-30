import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = ["src/app/admin", "src/components/admin"].flatMap((root) =>
  readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => join(root, name)),
);
const source = (file: string) => readFileSync(file, "utf8");

describe("the console's tables, for the keyboard and a phone", () => {
  it("lets the keyboard scroll every wide table that may hold nothing to focus", () => {
    // These hold a link or a button in every row, which is where the focus goes.
    const holdsControls = /<(Link|a|button)\b|<\w*(Link|Button|Actions)\b/;
    const stuck = files.filter((file) =>
      source(file)
        .split('className="admin__scroll"')
        .slice(1)
        .some((after) => {
          const table = after.split("</table>")[0]!;
          return !/^[^<]*?tabIndex(=\{|: )0/.test(table) && !holdsControls.test(table);
        }),
    );
    expect(stuck).toEqual([]);
  });

  it("keeps the Banned devices table from widening the page", () => {
    const page = source("src/app/admin/banned-devices/page.tsx");
    expect(page.indexOf("admin__scroll")).toBeGreaterThan(-1);
    expect(page.indexOf("admin__scroll")).toBeLessThan(page.indexOf("<table"));
  });

  it("gives the Homepage editor one level 1 heading: the preview has none", () => {
    expect(source("src/app/admin/homepage/_components/HomepagePreview.tsx")).not.toMatch(/<h1/);
  });
});
