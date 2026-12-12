/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

import { RosaryMysteries } from "@/components/ui/RosaryMysteries";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("RosaryMysteries", () => {
  it("defaults to Thursday's Luminous mysteries and marks them Today", () => {
    // 2026-06-04 is a Thursday.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-04T09:00:00"));
    render(<RosaryMysteries />);

    expect(new Date().getDay()).toBe(4);
    const todayButton = screen.getByRole("button", { name: "Luminous (today)" });
    expect(todayButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("The Baptism of Jesus in the Jordan")).toBeInTheDocument();
    // A mystery from a different set is not shown.
    expect(screen.queryByText("The Annunciation")).not.toBeInTheDocument();
  });

  it("renders all four mystery-set toggles", () => {
    render(<RosaryMysteries />);
    const group = screen.getByRole("group", { name: /mystery set/i });
    expect(within(group).getAllByRole("button")).toHaveLength(4);
  });

  it("switches the displayed mysteries when another set is chosen", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-04T09:00:00")); // Thursday → Luminous
    render(<RosaryMysteries />);
    expect(screen.getByText("The Baptism of Jesus in the Jordan")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Joyful/ }));
    expect(screen.getByText("The Annunciation")).toBeInTheDocument();
    expect(screen.queryByText("The Baptism of Jesus in the Jordan")).not.toBeInTheDocument();
  });

  it("names today's own weekday, not the first of the set's days", () => {
    // 2026-06-06 is a Saturday: the Joyful Mysteries, shared with Monday.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-06T09:00:00"));
    render(<RosaryMysteries />);
    expect(screen.getByText(/Today \(Saturday\) the Joyful Mysteries are prayed/)).toBeVisible();
  });

  it("uses the site's filter chips, selected in blue", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-04T09:00:00"));
    render(<RosaryMysteries />);
    const today = screen.getByRole("button", { name: "Luminous (today)" });
    expect(today).toHaveClass("vf-chip", "vf-filter-active");
    expect(screen.getByRole("button", { name: "Joyful" })).toHaveClass("vf-chip");
    expect(screen.getByRole("button", { name: "Joyful" })).not.toHaveClass("vf-filter-active");
  });

  it("leaves how many sets go across to the stylesheet, which follows the reader's text size", () => {
    render(<RosaryMysteries />);
    const group = screen.getByRole("group", { name: /mystery set/i });
    expect(group).toHaveClass("vf-mysteries-picker");
    // "sm:grid-cols-4" asks the window's pixels, which enlarged text does not move.
    expect(group.className).not.toMatch(/grid-cols|sm:|md:/);
  });

  it("sets a mystery's fruit as text, in the column's numbered steps", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-04T09:00:00"));
    const { container } = render(<RosaryMysteries />);
    const facts = container.querySelector(".vf-mystery-facts")!;
    expect(facts).toHaveTextContent(/^Fruit: /);
    expect(facts.innerHTML).not.toMatch(/rounded|bg-|border|uppercase/);
    expect(container.querySelector("ol")).toHaveClass("vf-steps");
    expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(5);
    expect(container.firstElementChild?.className).not.toMatch(/max-w-3xl|px-4/);
  });

  it("marks today's set in the words the page gives it", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-04T09:00:00"));
    render(<RosaryMysteries todayChip="{label} (hoy)" />);
    expect(screen.getByRole("button", { name: "Luminous (hoy)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Joyful" })).toBeInTheDocument();
  });

  it("says of its English that it is English, on a page in another language", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-04T09:00:00"));
    const { container } = render(
      <RosaryMysteries locale="de" todayChip="{label} (heute)" prayAlongSlug="rosary" />,
    );
    const own = (element: Element | null | undefined) =>
      element?.closest("[lang]")?.getAttribute("lang") ?? null;
    for (const text of [
      "The Mysteries of the Rosary",
      "Luminous Mysteries",
      "Prayed on Thursday",
      "The Baptism of Jesus in the Jordan",
    ]) {
      expect(own(screen.getByText(text)), text).toBe("en");
    }
    expect(own(screen.getByText(/^Today \(Thursday\)/))).toBe("en");
    expect(own(container.querySelector(".vf-mystery-facts"))).toBe("en");
    expect(own(screen.getByRole("group", { name: "Mystery set" }))).toBe("en");
    // What comes up after a press is told in the same voice.
    fireEvent.click(screen.getByRole("button", { name: "Joyful" }));
    expect(own(screen.getByText("The Annunciation"))).toBe("en");
    // The room held until the day is known, too.
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(<RosaryMysteries locale="de" />);
    expect(own(host.querySelector('[data-testid="mysteries-placeholder"]'))).toBe("en");

    cleanup();
    const english = render(<RosaryMysteries locale="en" />);
    expect(english.container.querySelector("[lang]")).toBeNull();
  });

  it("announces the set that has come up", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-04T09:00:00"));
    render(<RosaryMysteries />);
    fireEvent.click(screen.getByRole("button", { name: /^Joyful/ }));
    const heading = screen.getByRole("heading", { name: "Joyful Mysteries", level: 3 });
    expect(heading.closest("[aria-live]")).toHaveAttribute("aria-live", "polite");
  });

  describe("a tab left open past midnight", () => {
    // 2026-11-07 is a Saturday, the Joyful Mysteries; Sunday is the Glorious.
    const chip = (name: string) => screen.getByRole("button", { name });

    function openOnSaturdayNight() {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 10, 7, 23, 59));
      render(<RosaryMysteries />);
      expect(screen.getByText(/Today \(Saturday\) the Joyful Mysteries/)).toBeVisible();
      expect(chip("Joyful (today)")).toHaveAttribute("aria-pressed", "true");
    }

    function comeBackOnSundayMorning() {
      act(() => {
        vi.setSystemTime(new Date(2026, 10, 8, 8, 0));
        window.dispatchEvent(new Event("focus"));
      });
    }

    it("says what today is once the day has changed", () => {
      openOnSaturdayNight();
      act(() => {
        vi.advanceTimersByTime(2 * 60_000);
      });
      expect(screen.getByText(/Today \(Sunday\) the Glorious Mysteries are prayed/)).toBeVisible();
      expect(chip("Glorious (today)")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Joyful (today)" })).toBeNull();
    });

    it("keeps the set on show under someone still praying from it", () => {
      openOnSaturdayNight();
      act(() => {
        vi.advanceTimersByTime(2 * 60_000);
      });
      expect(chip("Joyful")).toHaveAttribute("aria-pressed", "true");
      expect(chip("Glorious (today)")).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByText("The Annunciation")).toBeInTheDocument();
    });

    it("comes up on today's set when the visitor comes back in the morning", () => {
      openOnSaturdayNight();
      comeBackOnSundayMorning();
      expect(chip("Glorious (today)")).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByText("The Resurrection")).toBeInTheDocument();
      expect(screen.queryByText("The Annunciation")).toBeNull();
    });

    it("stays on a set the visitor chose for themselves", () => {
      openOnSaturdayNight();
      fireEvent.click(chip("Sorrowful"));
      comeBackOnSundayMorning();
      expect(chip("Sorrowful")).toHaveAttribute("aria-pressed", "true");
      expect(chip("Glorious (today)")).toHaveAttribute("aria-pressed", "false");
    });
  });

  it("shows each mystery's meditation reading and fruit", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-04T09:00:00"));
    render(<RosaryMysteries />);
    fireEvent.click(screen.getByRole("button", { name: /^Joyful/ }));
    // The Annunciation → Luke 1:26–38, fruit Humility.
    expect(screen.getByText("Luke 1:26–38")).toBeInTheDocument();
    expect(screen.getByText(/Fruit: Humility/)).toBeInTheDocument();
  });
});

// The server, and the browser's first render, do not know the visitor's day. The five
// mysteries, the line saying today's set and the pray-along button used to appear only
// once the page woke, and the prayers and footer under them dropped by about 700px:
// a reader sent by "Prayer texts" saw the page run away from them.
describe("RosaryMysteries before the visitor's day is known", () => {
  it("holds the room of the five mysteries, today's line and the button, hidden from a screen reader", () => {
    const html = renderToStaticMarkup(<RosaryMysteries prayAlongSlug="how-to-pray-the-rosary" />);
    const host = document.createElement("div");
    host.innerHTML = html;
    const placeholder = host.querySelector('[data-testid="mysteries-placeholder"]');
    expect(placeholder).toHaveAttribute("aria-hidden", "true");
    expect(placeholder!.querySelectorAll(".vf-step")).toHaveLength(5);
    // In the finished block's own classes, so each line wraps where the real one will.
    expect(placeholder!.querySelector(".vf-subhead-sm")).not.toBeNull();
    expect(placeholder!.querySelector(".vf-detail-meta")).not.toBeNull();
    expect(placeholder!.querySelectorAll(".vf-step-title")).toHaveLength(5);
    expect(placeholder!.querySelectorAll(".vf-mystery-facts p")).toHaveLength(10);
    const note = host.querySelector(".vf-detail-note");
    expect(note).toHaveAttribute("aria-hidden", "true");
    // Drawn as placeholder bars in the shape of the line it holds room for.
    expect(note!.querySelector(".vf-skeleton-text")).not.toBeNull();
    expect(placeholder!.querySelectorAll(".vf-skeleton-text").length).toBeGreaterThanOrEqual(22);
    const button = host.querySelector(".vf-mysteries-head .vf-pray-along-button");
    expect(button).toHaveClass("vf-skeleton-control");
    expect(button!.closest('[aria-hidden="true"]')).not.toBeNull();
    // Nothing in it is a heading or a list a screen reader would stop on.
    expect(placeholder!.querySelector("h3, h4, ol, ul")).toBeNull();
  });

  it("gives the room to the day's own mysteries once the day is known", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-04T09:00:00")); // Thursday: Luminous
    render(<RosaryMysteries prayAlongSlug="how-to-pray-the-rosary" />);
    expect(screen.queryByTestId("mysteries-placeholder")).not.toBeInTheDocument();
    expect(screen.getByText("The Baptism of Jesus in the Jordan")).toBeInTheDocument();
    expect(document.querySelector(".vf-skeleton-control")).toBeNull();
  });

  it("holds no button's room on a page that has no button", () => {
    const html = renderToStaticMarkup(<RosaryMysteries />);
    const host = document.createElement("div");
    host.innerHTML = html;
    expect(host.querySelector(".vf-pray-along-button")).toBeNull();
  });
});
