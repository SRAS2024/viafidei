/**
 * @vitest-environment jsdom
 *
 * Tab loading + empty state component tests (spec §19).
 */

import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";

import { createTranslator } from "@/lib/i18n/translator";
import { addWordsKey, ITEM_SLUG, SACRAMENT_KEYS } from "@/lib/sacraments/received";

const locale = vi.hoisted(() => ({ current: "en" as "en" | "es" }));
vi.mock("@/lib/i18n/server", () => ({
  getTranslator: async () => ({ t: createTranslator(locale.current) }),
}));

// The address of the page the placeholder stands for: a reading page's placeholder is the
// same for every page of its kind, and a sacrament's says which words its control will have.
const pathname = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => pathname.current,
}));

import { DETAIL_SHAPES } from "@/components/ui/detail-skeleton-shapes";
import {
  DetailLoadingSkeleton,
  TabEmptyState,
  TabLoadingSkeleton,
} from "@/components/ui/TabLoadingSkeleton";

afterEach(() => {
  cleanup();
  locale.current = "en";
  pathname.current = "/";
});

/** The placeholder is a server component: it awaits the reader's language first. */
const skeleton = (props: ComponentProps<typeof TabLoadingSkeleton>) => TabLoadingSkeleton(props);

describe("TabLoadingSkeleton", () => {
  it("renders the supplied title", async () => {
    render(await skeleton({ title: "Prayers" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Prayers");
  });

  it("renders the requested number of skeleton cards", async () => {
    render(await skeleton({ title: "Sacraments", cards: 7 }));
    const cards = screen.getAllByTestId("tab-loading-card");
    expect(cards).toHaveLength(7);
  });

  it("defaults to 6 skeleton cards when no count is supplied", async () => {
    render(await skeleton({ title: "Saints" }));
    const cards = screen.getAllByTestId("tab-loading-card");
    expect(cards).toHaveLength(6);
  });

  it("holds a row of chips by their words, so they wrap as the real ones do", async () => {
    const { container } = render(
      await skeleton({ title: "Rites", filterLabels: ["All", "Latin (Western)"] }),
    );
    const chips = [...container.querySelectorAll(".vf-list-controls .vf-chip")];
    expect(chips.map((chip) => chip.textContent)).toEqual(["All", "Latin (Western)"]);
    // Their words take up room and nothing else: not seen, not read, not pressed.
    expect(chips[0]!.firstElementChild).toHaveClass("invisible");
    expect(chips[0]!.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(chips[0]!.parentElement).toHaveClass("pointer-events-none", "flex-wrap");
  });

  it("tells a screen reader it is loading, from outside the busy wrapper", async () => {
    render(await skeleton({ title: "History", subtitle: "A sentence." }));
    const status = screen.getByRole("status");
    await waitFor(() => expect(status).toHaveTextContent("Loading the latest published content"));
    expect(status).toHaveClass("sr-only");
    // A live region inside something busy may be held back until it is gone.
    expect(status.closest('[aria-busy="true"]')).toBeNull();
    expect(screen.getByTestId("tab-loading")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("tab-loading")).not.toHaveAttribute("role");
  });

  it("says so in the reader's language", async () => {
    locale.current = "es";
    render(await skeleton({ title: "Oraciones" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Cargando el contenido publicado"),
    );
  });

  it("holds a missing sentence's place with the same words, not read out twice", async () => {
    const { container } = render(await skeleton({ title: "Saints of the day" }));
    const lede = container.querySelector(".vf-page-hero-lede");
    expect(lede).toHaveTextContent("Loading the latest published content");
    expect(lede).toHaveAttribute("aria-hidden", "true");
    cleanup();
    const withSentence = render(await skeleton({ title: "Saints", subtitle: "A sentence." }));
    expect(withSentence.container.querySelectorAll(".vf-page-hero-lede")).toHaveLength(1);
    expect(screen.getByText("A sentence.")).not.toHaveAttribute("aria-hidden");
  });

  it("drops a label that only repeats the title, as the finished page does", async () => {
    const { container } = render(await skeleton({ eyebrow: "Prayers", title: "Prayers" }));
    expect(container.querySelector(".vf-eyebrow")).toBeNull();
    cleanup();
    const translated = render(await skeleton({ eyebrow: "Oraciones", title: "Prayers" }));
    expect(translated.container.querySelector(".vf-eyebrow")).toHaveTextContent("Oraciones");
  });

  it("lays each line out in the finished card's own classes", async () => {
    render(await skeleton({ title: "Novenas", cards: 1, metaLines: 2, themeLines: 2 }));
    const card = screen.getByTestId("tab-loading-card");
    expect(card.querySelector(".vf-entry-title")).not.toBeNull();
    expect(card.querySelectorAll(".vf-entry-meta")).toHaveLength(2);
    expect(card.querySelectorAll(".vf-entry-theme .vf-skeleton")).toHaveLength(2);
    expect(card.querySelectorAll(".vf-entry-summary .vf-skeleton")).toHaveLength(4);
    expect(card.querySelector(".vf-entry-action")).not.toBeNull();
  });

  it("leaves off the description and its action for a list without them", async () => {
    render(await skeleton({ title: "Popes", cards: 1, summary: false }));
    const card = screen.getByTestId("tab-loading-card");
    expect(card.querySelector(".vf-entry-summary")).toBeNull();
    expect(card.querySelector(".vf-entry-action")).toBeNull();
  });

  it("holds the filter's width beside the search, and no more than that", async () => {
    const { container, rerender } = render(await skeleton({ title: "Saints" }));
    const filter = () => container.querySelector<HTMLElement>(".vf-list-controls > span");
    expect(filter()).toBeNull();
    rerender(await skeleton({ title: "Saints", filterWidth: "5.125rem" }));
    expect(filter()).toHaveStyle({ width: "5.125rem" });
  });

  it("holds the room of a section heading, hidden from a screen reader", async () => {
    const { container } = render(await skeleton({ title: "Liturgy", heading: "Mass & Rites" }));
    expect(container.querySelector(".vf-section-head")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector(".vf-section-title")?.textContent).toBe("Mass & Rites");
  });

  // The footer stood in the middle of the screen under a short placeholder, and the
  // cards pushed it away when they came (Prayers at 1280 wide, CLS 0.056).
  it("holds the rest of the window, so the footer waits below it", async () => {
    render(await skeleton({ title: "Prayers" }));
    expect(screen.getByTestId("tab-loading")).toHaveClass("vf-loading-page");
  });
});

/** A reading page's placeholder: a server component, as the list's is. */
const detail = (props: ComponentProps<typeof DetailLoadingSkeleton>) =>
  DetailLoadingSkeleton(props);

describe("DetailLoadingSkeleton", () => {
  it("holds the window and the reading column while it says it is loading", async () => {
    render(await detail({}));
    const busy = screen.getByTestId("detail-loading");
    expect(busy).toHaveClass("vf-detail", "vf-loading-page");
    expect(busy).toHaveAttribute("aria-busy", "true");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Loading"));
  });

  it("shows a screen reader nothing but the status: no stand-in heading, button or list", async () => {
    render(await detail(DETAIL_SHAPES.prayer));
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  // A prayer's page is its title, the pray-along, Share and Save buttons, the Latin
  // chip and the prayer: each held in its own classes, so each lands where it stood.
  it("holds a prayer's title, its three buttons at their own sizes, its chip and its lines", async () => {
    const { container } = render(await detail(DETAIL_SHAPES.prayer));
    const title = container.querySelector(".vf-detail-title");
    expect(title).toHaveClass("vf-skeleton-heading");
    expect(title).toHaveAttribute("aria-hidden", "true");

    const actions = container.querySelector(".vf-skeleton-actions");
    expect(actions).toHaveAttribute("aria-hidden", "true");
    const buttons = actions!.querySelectorAll(".vf-skeleton-control");
    expect(buttons).toHaveLength(3);
    // The round megaphone, then Share and Save with their own words, unseen.
    expect(buttons[0]).toHaveClass("vf-btn", "vf-btn-sm", "vf-pray-along-button");
    expect(buttons[0]!.closest(".vf-pray-along")).not.toBeNull();
    expect(buttons[1]).toHaveClass("vf-btn", "vf-btn-sm");
    expect(buttons[1]!.querySelector(".vf-skeleton-glyph")).not.toBeNull();
    expect(buttons[1]!.querySelector(".invisible")?.textContent).toBe("Share");
    expect(buttons[2]!.querySelector(".invisible")?.textContent).toBe("Save");

    const chips = container.querySelector(".vf-prayer-block > .vf-language-chips");
    expect(chips?.querySelectorAll(".vf-skeleton-control")).toHaveLength(1);
    expect(chips?.textContent).toBe("Latin");
    expect(container.querySelectorAll(".vf-prayer .vf-skeleton").length).toBeGreaterThan(6);
    expect(container.querySelector(".vf-facts")).toBeNull();
  });

  it("holds a saint's facts and two buttons, then the biography's lines", async () => {
    const { container } = render(await detail(DETAIL_SHAPES.saint));
    expect(container.querySelector(".vf-skeleton-eyebrow")).toBeNull();
    expect(container.querySelectorAll(".vf-facts dt")).toHaveLength(2);
    expect(container.querySelectorAll(".vf-skeleton-actions .vf-skeleton-control")).toHaveLength(2);
    expect(container.querySelector(".vf-pray-along-button")).toBeNull();
    expect(container.querySelector(".vf-detail-section .vf-reading")).not.toBeNull();
  });

  it("holds a guide's label, two-line title, line of details, three buttons and sentence", async () => {
    const { container } = render(await detail(DETAIL_SHAPES.guide));
    const eyebrow = container.querySelector(".vf-skeleton-eyebrow");
    expect(eyebrow).not.toBeNull();
    // A label first, then the title: the finished page's spacing between them applies.
    expect(eyebrow!.nextElementSibling).toHaveClass("vf-detail-title");
    expect(container.querySelectorAll(".vf-detail-title > span")).toHaveLength(2);
    expect(container.querySelector(".vf-detail-meta")).not.toBeNull();
    // Every guide but the Rosary prays its prayers from the top of the page.
    expect(container.querySelectorAll(".vf-skeleton-actions .vf-skeleton-control")).toHaveLength(3);
    expect(container.querySelector(".vf-skeleton-actions .vf-pray-along-button")).not.toBeNull();
    expect(container.querySelectorAll(".vf-lede > span")).toHaveLength(3);
  });

  // A novena's title says "Novena", and its page shows no label over it.
  it("holds no label over a novena's title", async () => {
    const { container } = render(await detail(DETAIL_SHAPES.novena));
    expect(container.querySelector(".vf-skeleton-eyebrow")).toBeNull();
    expect(container.querySelectorAll(".vf-detail-title > span")).toHaveLength(2);
  });

  it("names the buttons in the reader's language, as the buttons it stands for are", async () => {
    locale.current = "es";
    const { container } = render(await detail(DETAIL_SHAPES.saint));
    const words = [...container.querySelectorAll(".vf-skeleton-actions .invisible")].map(
      (el) => el.textContent,
    );
    expect(words).toEqual([
      createTranslator("es")("share.action"),
      createTranslator("es")("save.favorite"),
    ]);
  });

  // While a page streams in, its placeholder and the page are both in the document for a
  // moment: a test or script asking for ".vf-detail-header .vf-eyebrow" or the actions row's
  // buttons met two and failed in strict mode (e2e/reader-language.spec.ts).
  it("names its label and its row of buttons apart from the page's own", async () => {
    const { container } = render(await detail(DETAIL_SHAPES.guide));
    expect(container.querySelector(".vf-eyebrow")).toBeNull();
    expect(container.querySelector(".vf-detail-actions")).toBeNull();
    expect(container.querySelector(".vf-skeleton-eyebrow")).not.toBeNull();
    expect(container.querySelector(".vf-skeleton-actions")).not.toBeNull();
  });

  it("still sets a known title as the page's heading", async () => {
    render(await detail({ title: "Saint Joseph" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Saint Joseph");
  });
});

/** The CSS rule whose selector list is exactly this, as written in the stylesheet. */
function rule(selector: string): string {
  const css = readFileSync("src/app/globals.css", "utf8");
  const start = css.indexOf(`  ${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
}

// The seven sacraments' pages show their add control in place of Save, in the sacrament's
// own words: "Received Anointing of the Sick" is many times "Save", and the placeholder held
// Save's room, so where the row wraps (a phone, larger text) the page jumped down a line
// when the control came.
describe("DetailLoadingSkeleton on a sacrament's page", () => {
  const addPlaceholder = (container: HTMLElement) =>
    container.querySelectorAll(".vf-skeleton-actions .vf-skeleton-control")[1]!;

  it.each(SACRAMENT_KEYS)(
    "holds the room of %s's add control: its words, after its mark's room",
    async (key) => {
      pathname.current = `/sacraments/${ITEM_SLUG[key]}`;
      const { container } = render(await detail(DETAIL_SHAPES.sacrament));
      const controls = container.querySelectorAll(".vf-skeleton-actions .vf-skeleton-control");
      expect(controls).toHaveLength(2);
      expect(controls[0]!.querySelector(".invisible")?.textContent).toBe("Share");
      const add = addPlaceholder(container);
      // The control's own button classes, in a box of the measures of its own.
      expect(add).toHaveClass("vf-btn", "vf-btn-sm");
      expect(add.parentElement).toHaveClass("vf-skeleton-add");
      const words = add.querySelector(".vf-skeleton-add-words");
      expect(words?.firstElementChild).toHaveClass("vf-skeleton-add-glyph");
      expect(words?.querySelector(".invisible")?.textContent).toBe(
        createTranslator("en")(addWordsKey(key)),
      );
      expect(add.textContent).not.toBe("Save");
    },
  );

  it("holds the words the control draws, not the page's name: Received Anointing of the Sick", async () => {
    pathname.current = "/sacraments/anointing-of-the-sick";
    const { container } = render(await detail(DETAIL_SHAPES.sacrament));
    expect(addPlaceholder(container).textContent).toBe("Received Anointing of the Sick");
  });

  it("holds them in the reader's language", async () => {
    locale.current = "es";
    pathname.current = "/sacraments/holy-orders";
    const { container } = render(await detail(DETAIL_SHAPES.sacrament));
    expect(addPlaceholder(container).textContent).toBe(
      createTranslator("es")("profile.milestones.preset.holy-orders"),
    );
  });

  it("keeps Save's room on any other page of the kind, which keeps Save", async () => {
    pathname.current = "/sacraments/sacramentals";
    const { container } = render(await detail(DETAIL_SHAPES.sacrament));
    expect(container.querySelector(".vf-skeleton-add")).toBeNull();
    expect(addPlaceholder(container).querySelector(".invisible")?.textContent).toBe("Save");
  });

  it("is hidden from a screen reader with its row, and named apart from the page's control", async () => {
    pathname.current = "/sacraments/baptism";
    const { container } = render(await detail(DETAIL_SHAPES.sacrament));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(addPlaceholder(container).closest('[aria-hidden="true"]')).toHaveClass(
      "vf-skeleton-actions",
    );
    // While the page streams in, both are in the document: whatever looks for the
    // control's classes must find the page's alone.
    expect(container.querySelector(".vf-sacrament-add, .vf-sacrament-add-words")).toBeNull();
  });

  it("takes the control's measures: its box, its words' wrapping and its mark's room", () => {
    expect(rule(".vf-skeleton-add")).toMatch(/min-width: 0;\s+max-width: 100%;/);
    expect(rule(".vf-sacrament-add")).toMatch(/min-width: 0;\s+max-width: 100%;/);
    expect(rule(".vf-skeleton-add-words")).toMatch(/overflow-wrap: break-word;/);
    expect(rule(".vf-sacrament-add-words")).toMatch(/overflow-wrap: break-word;/);
    // The drawn mark is 1em square (SacramentAdd's PlusGlyph), set apart from the words.
    const mark = rule(".vf-skeleton-add-glyph");
    expect(mark).toMatch(/display: inline-block;/);
    expect(mark).toMatch(/width: 1em;/);
    expect(mark).toMatch(/height: 1em;/);
    const real = rule(".vf-sacrament-add-words > .vf-btn-glyph");
    for (const measure of ["margin-inline-end", "vertical-align"]) {
      const of = (block: string) => block.match(new RegExp(`${measure}: ([^;]+);`))?.[1];
      expect(of(mark), measure).toBe(of(real));
      expect(of(real), measure).toBeDefined();
    }
  });
});

describe("TabEmptyState", () => {
  it("renders the supplied title", () => {
    render(<TabEmptyState title="No prayers yet" />);
    expect(screen.getByText("No prayers yet")).toBeInTheDocument();
  });

  it("renders the default 'still building' description", () => {
    render(<TabEmptyState title="No saints yet" />);
    expect(screen.getByText(/factory is still building content/i)).toBeInTheDocument();
  });

  it("renders a custom description when supplied", () => {
    render(<TabEmptyState title="Empty" description="Custom message goes here." />);
    expect(screen.getByText("Custom message goes here.")).toBeInTheDocument();
  });
});
