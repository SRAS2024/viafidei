/**
 * @vitest-environment jsdom
 */
/**
 * The credit lines at the foot of an item's page (1.3, X1): quiet small print, links that
 * say they open a new tab, the article and the licence each a link of its own, and English
 * credits marked as English on a page in another language.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ItemNotices } from "@/components/ui/ItemNotices";
import type { ItemNotice } from "@/lib/content-shared/sources/item-notices";
import { createTranslator } from "@/lib/i18n/translator";

const ADAPTED: ItemNotice = {
  kind: "adapted",
  work: "Wikipedia",
  title: "Pope Urban III",
  titleLang: "en",
  url: "https://en.wikipedia.org/wiki/Pope_Urban_III",
  licence: { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
};
const ICEL: ItemNotice = {
  kind: "credit",
  source: "roman-missal-icel-2010",
  text: "Excerpts from the English translation of The Roman Missal © 2010, International Commission on English in the Liturgy Corporation. All rights reserved.",
  url: null,
};
const OSM: ItemNotice = {
  kind: "credit",
  source: "openstreetmap",
  text: "© OpenStreetMap contributors",
  url: "https://www.openstreetmap.org/copyright",
};

/** The text as seen, without what only a screen reader hears. */
function seen(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll(".sr-only").forEach((n) => n.remove());
  return copy.textContent ?? "";
}

afterEach(() => cleanup());

describe("ItemNotices", () => {
  it("renders nothing when the page owes no notice", () => {
    const { container } = render(<ItemNotices notices={[]} t={createTranslator("en")} />);
    expect(container.innerHTML).toBe("");
  });

  it("credits an adaptation in one quiet line: the article and the licence linked", () => {
    const { container } = render(<ItemNotices notices={[ADAPTED]} t={createTranslator("en")} />);
    const line = container.querySelector("p")!;
    expect(line).toHaveClass("vf-fineprint");
    expect(seen(line)).toBe("Adapted from Wikipedia (Pope Urban III), CC BY-SA 4.0");
    const article = screen.getByRole("link", {
      name: "Wikipedia (Pope Urban III) (opens in a new tab)",
    });
    expect(article).toHaveAttribute("href", ADAPTED.url);
    expect(article).toHaveAttribute("target", "_blank");
    expect(article.getAttribute("rel")).toContain("noopener");
    const licence = screen.getByRole("link", { name: "CC BY-SA 4.0 (opens in a new tab)" });
    expect(licence).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");
    expect(licence.getAttribute("rel")).toContain("license");
    // The comma between the two links is not a stop of its own for a screen reader.
    expect(line.querySelector('[aria-hidden="true"]')!.textContent).toBe(", ");
  });

  it("says it in the reader's language, the English title marked as English", () => {
    const { container } = render(<ItemNotices notices={[ADAPTED]} t={createTranslator("es")} />);
    expect(seen(container.querySelector("p")!)).toBe(
      "Adaptado de Wikipedia (Pope Urban III), CC BY-SA 4.0",
    );
    expect(screen.getByText("Wikipedia (Pope Urban III)")).toHaveAttribute("lang", "en");
    expect(
      screen.getByRole("link", { name: /^Wikipedia \(Pope Urban III\)/ }),
    ).toHaveAccessibleName(
      `Wikipedia (Pope Urban III) ${createTranslator("es")("common.opensInNewTab")}`,
    );
  });

  it("keeps the reader's word order around the source", () => {
    const { container } = render(<ItemNotices notices={[ADAPTED]} t={createTranslator("ko")} />);
    expect(seen(container.querySelector("p")!)).toBe(
      "Wikipedia (Pope Urban III)의 글을 바탕으로 다시 씀, CC BY-SA 4.0",
    );
  });

  it("gives a credit as its source words it, in English, marked so on another language's page", () => {
    const english = render(<ItemNotices notices={[ICEL]} t={createTranslator("en")} />);
    const line = screen.getByText(ICEL.kind === "credit" ? ICEL.text : "");
    expect(line.tagName).toBe("P");
    expect(line).toHaveClass("vf-fineprint");
    expect(line).not.toHaveAttribute("lang");
    // Not a link: the notice itself is what is owed.
    expect(screen.queryAllByRole("link")).toEqual([]);
    english.unmount();

    render(<ItemNotices notices={[ICEL, OSM]} t={createTranslator("fr")} />);
    const lines = document.querySelectorAll("p");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveAttribute("lang", "en");
    const osm = screen.getByRole("link", { name: /^© OpenStreetMap contributors/ });
    expect(osm).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
    // The new-tab note is said in the reader's own language inside the English line.
    const note = osm.querySelector(".sr-only")!;
    expect(note).toHaveAttribute("lang", "fr");
    expect(note.textContent?.trim()).toBe(createTranslator("fr")("common.opensInNewTab"));
  });
});
