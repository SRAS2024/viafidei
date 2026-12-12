/**
 * @vitest-environment jsdom
 *
 * The megaphone, for a VoiceOver user: a labelled button that says what it will do,
 * a Stop button while a prayer is under way, every change said in a status region,
 * and focus never dropped; for a sighted reader, the same words on screen; and the
 * prayer following the page's language when the reader changes it.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

type State = { status: string; targetId: string | null };

const player = vi.hoisted(() => {
  let state: State = { status: "idle", targetId: null };
  const listeners = new Set<(s: State) => void>();
  return {
    set(next: State) {
      state = next;
      for (const l of listeners) l(state);
    },
    reset() {
      state = { status: "idle", targetId: null };
      listeners.clear();
    },
    getPlayerState: () => state,
    subscribePlayer: (l: (s: State) => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    startPrayAlong: vi.fn(),
    pausePrayAlong: vi.fn(),
    resumePrayAlong: vi.fn(),
    stopPrayAlong: vi.fn(),
    registerPrayAlongButton: vi.fn(() => () => undefined),
    followPrayAlongLanguage: vi.fn(),
    targetIdOf: (t: { kind: string; slug?: string; day?: number; set?: string }) =>
      [t.kind, t.slug ?? "", t.day ?? "", t.set ?? ""].join(":"),
  };
});

/** The prayer language the page shows (the chips' choice); a test may change it. */
const chips = vi.hoisted(() => ({ language: "la" as string | null }));

vi.mock("@/components/pray-along/player", () => player);
vi.mock("@/components/ui/PrayerLanguageChips", () => ({
  usePrayerLanguage: () => ({ language: chips.language, toggle: () => undefined }),
}));

import {
  PrayAlongButton,
  PrayAlongLabelsProvider,
  type PrayAlongLabels,
} from "@/components/pray-along/PrayAlongButton";
import { RATE_STORAGE_KEY, resetRateForTests } from "@/components/pray-along/rate-store";

const TARGET = { kind: "prayer" as const, slug: "hail-mary" };
const ID = "prayer:hail-mary::";

beforeEach(() => {
  player.reset();
  resetRateForTests();
  window.localStorage.clear();
  chips.language = "la";
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PrayAlongButton", () => {
  it("is a labelled button that starts nothing until pressed", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    const button = screen.getByRole("button", { name: "Pray along: Hail Mary" });
    expect(button).not.toHaveAttribute("disabled");
    expect(player.startPrayAlong).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /stop/i })).toBeNull();
  });

  it("starts the prayer in the language the reader chose (Latin here)", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    fireEvent.click(screen.getByRole("button", { name: "Pray along: Hail Mary" }));
    expect(player.startPrayAlong).toHaveBeenCalledWith(TARGET, {
      chosen: "la",
      title: "Hail Mary",
    });
  });

  it("names pause, resume and stop while praying, and says each change", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    act(() => player.set({ status: "loading", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent("Preparing the audio…");
    act(() => player.set({ status: "playing", targetId: ID }));
    expect(
      screen.getByRole("button", { name: "Pause praying along: Hail Mary" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Stop praying along: Hail Mary" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Praying along.");
    fireEvent.click(screen.getByRole("button", { name: "Pause praying along: Hail Mary" }));
    expect(player.pausePrayAlong).toHaveBeenCalled();
    act(() => player.set({ status: "paused", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent("Paused.");
    fireEvent.click(screen.getByRole("button", { name: "Resume praying along: Hail Mary" }));
    expect(player.resumePrayAlong).toHaveBeenCalled();
    act(() => player.set({ status: "finished", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent("Finished.");
    expect(screen.queryByRole("button", { name: /stop/i })).toBeNull();
  });

  it("puts focus back on the megaphone when Stop is pressed and disappears", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    act(() => player.set({ status: "playing", targetId: ID }));
    const stop = screen.getByRole("button", { name: "Stop praying along: Hail Mary" });
    stop.focus();
    fireEvent.click(stop);
    expect(player.stopPrayAlong).toHaveBeenCalled();
    act(() => player.set({ status: "stopped", targetId: ID }));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Pray along: Hail Mary" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Stopped.");
  });

  it("says at once, and plainly, when a line of the prayer can never be said", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    screen.getByRole("button", { name: "Pray along: Hail Mary" }).focus();
    act(() => player.set({ status: "loading", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent("Preparing the audio…");
    act(() => player.set({ status: "missing", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "This prayer cannot be prayed aloud, because part of its audio could not be made.",
    );
    // Nothing is under way: no Stop or speed, and the megaphone keeps focus, named as
    // before the press.
    expect(screen.queryByRole("button", { name: /^Stop/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Speed/ })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Pray along: Hail Mary" }),
    );
  });

  it("puts focus back on the megaphone when Stop goes because a line can never be said", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    act(() => player.set({ status: "loading", targetId: ID }));
    screen.getByRole("button", { name: "Stop praying along: Hail Mary" }).focus();
    act(() => player.set({ status: "missing", targetId: ID }));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Pray along: Hail Mary" }),
    );
  });

  it("stays quiet when another prayer on the page is the one playing", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    act(() => player.set({ status: "playing", targetId: "prayer:our-father::" }));
    expect(screen.getByRole("button", { name: "Pray along: Hail Mary" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("draws its level meter only while praying, hidden from screen readers", () => {
    const { container } = render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    expect(container.querySelector(".vf-pray-along-level")).toBeNull();
    act(() => player.set({ status: "playing", targetId: ID }));
    expect(container.querySelector(".vf-pray-along-level")).toHaveAttribute("aria-hidden", "true");
  });

  it("shows the speed right of Stop while praying, steps through the speeds and says each", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    expect(screen.queryByRole("button", { name: /^Speed/ })).toBeNull();
    act(() => player.set({ status: "playing", targetId: ID }));
    const stop = screen.getByRole("button", { name: "Stop praying along: Hail Mary" });
    const speed = screen.getByRole("button", { name: "Speed 1x" });
    expect(speed).toHaveTextContent("1x");
    expect(stop.nextElementSibling).toBe(speed);
    fireEvent.click(speed);
    expect(screen.getByRole("button", { name: "Speed 1.25x" })).toHaveTextContent("1.25x");
    expect(screen.getByRole("status")).toHaveTextContent("Speed 1.25x");
    fireEvent.click(screen.getByRole("button", { name: "Speed 1.25x" }));
    expect(screen.getByRole("status")).toHaveTextContent("Speed 1.5x");
    fireEvent.click(screen.getByRole("button", { name: "Speed 1.5x" }));
    expect(screen.getByRole("status")).toHaveTextContent("Speed 1x");
    expect(window.localStorage.getItem(RATE_STORAGE_KEY)).toBe("1");
    // The next change of state is said in its place; paused, the speed can still change.
    act(() => player.set({ status: "paused", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent("Paused.");
    expect(screen.getByRole("button", { name: "Speed 1x" })).toBeInTheDocument();
    act(() => player.set({ status: "finished", targetId: ID }));
    expect(screen.queryByRole("button", { name: /^Speed/ })).toBeNull();
  });

  it("opens at the speed this browser last chose", () => {
    window.localStorage.setItem(RATE_STORAGE_KEY, "1.5");
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    act(() => player.set({ status: "playing", targetId: ID }));
    expect(screen.getByRole("button", { name: "Speed 1.5x" })).toHaveTextContent("1.5x");
  });

  it("writes the speed in the reader's language, with its decimal mark", () => {
    const french: PrayAlongLabels = {
      play: "Prier avec : {title}",
      pause: "Mettre en pause : {title}",
      resume: "Reprendre : {title}",
      stop: "Arrêter la prière : {title}",
      preparing: "Préparation de l'audio pour {title}",
      loading: "Préparation de l'audio…",
      playing: "Prière en cours.",
      paused: "En pause.",
      waiting: "La suite est en préparation…",
      stopped: "Arrêtée.",
      finished: "Terminée.",
      unavailable: "Pas encore prête.",
      missing: "Impossible de la réciter à voix haute.",
      error: "Lecture impossible.",
      speed: "Vitesse {rate}",
      locale: "fr",
    };
    render(
      <PrayAlongLabelsProvider labels={french}>
        <PrayAlongButton target={TARGET} title="Je vous salue Marie" />
      </PrayAlongLabelsProvider>,
    );
    act(() => player.set({ status: "playing", targetId: ID }));
    fireEvent.click(screen.getByRole("button", { name: "Vitesse 1x" }));
    expect(screen.getByRole("button", { name: "Vitesse 1,25x" })).toHaveTextContent("1,25x");
    expect(screen.getByRole("status")).toHaveTextContent("Vitesse 1,25x");
  });

  it("puts focus back on the megaphone when the speed button goes with the prayer", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    act(() => player.set({ status: "playing", targetId: ID }));
    screen.getByRole("button", { name: "Speed 1x" }).focus();
    act(() => player.set({ status: "finished", targetId: ID }));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Pray along: Hail Mary" }),
    );
  });
});

describe("PrayAlongButton: language, speed and failures", () => {
  it("has the player follow a change of the prayer language, not the page's first one", () => {
    const { rerender } = render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    expect(player.followPrayAlongLanguage).not.toHaveBeenCalled();
    chips.language = null;
    rerender(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    expect(player.followPrayAlongLanguage).toHaveBeenCalledWith(ID, null);
    chips.language = "el";
    rerender(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    expect(player.followPrayAlongLanguage).toHaveBeenLastCalledWith(ID, "el");
  });

  it("never says the old speed again when the prayer comes back to the same state", () => {
    render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    act(() => player.set({ status: "playing", targetId: ID }));
    fireEvent.click(screen.getByRole("button", { name: "Speed 1x" }));
    expect(screen.getByRole("status")).toHaveTextContent("Speed 1.25x");
    act(() => player.set({ status: "waiting", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent("The next part is being prepared…");
    act(() => player.set({ status: "playing", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent("Praying along.");
    act(() => player.set({ status: "finished", targetId: ID }));
    act(() => player.set({ status: "loading", targetId: ID }));
    act(() => player.set({ status: "playing", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent("Praying along.");
  });

  it("names the megaphone Resume after a failure whose place is kept, and says how to go on", () => {
    const { container } = render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
    act(() => player.set({ status: "playing", targetId: ID }));
    act(() =>
      player.set({ status: "error", targetId: ID, resumable: true } as {
        status: string;
        targetId: string;
      }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "The audio could not be played. Press “Resume praying along” to go on from where it stopped.",
    );
    // The eye sees only the megaphone, not the name VoiceOver reads, so the note names it.
    expect(container.querySelector(".vf-pray-along-note")).toHaveTextContent(
      "The audio could not be played. Press the megaphone to go on from where it stopped.",
    );
    const resume = screen.getByRole("button", { name: "Resume praying along: Hail Mary" });
    expect(screen.queryByRole("button", { name: /^Stop/ })).toBeNull();
    fireEvent.click(resume);
    expect(player.startPrayAlong).toHaveBeenCalledWith(TARGET, {
      chosen: "la",
      title: "Hail Mary",
    });
    // Not ready yet, with the place kept, says the same.
    act(() =>
      player.set({ status: "unavailable", targetId: ID, resumable: true } as {
        status: string;
        targetId: string;
      }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "The audio for this prayer is not ready yet. Please try again in a little while. Press “Resume praying along” to go on from where it stopped.",
    );
    // Without a kept place, a failure starts again from the beginning: "Pray along".
    act(() => player.set({ status: "error", targetId: ID }));
    expect(screen.getByRole("status")).toHaveTextContent(/^The audio could not be played\.$/);
    expect(screen.getByRole("button", { name: "Pray along: Hail Mary" })).toBeInTheDocument();
  });

  it("shows each state on screen for the eye, hidden from screen readers, which hear it once", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<PrayAlongButton target={TARGET} title="Hail Mary" />);
      const note = () => container.querySelector(".vf-pray-along-note");
      act(() => player.set({ status: "loading", targetId: ID }));
      // A playlist that comes at once shows nothing, so the row does not flicker.
      expect(note()).toBeNull();
      act(() => vi.advanceTimersByTime(950));
      expect(note()).toHaveTextContent("Preparing the audio…");
      expect(note()).toHaveAttribute("aria-hidden", "true");
      act(() => player.set({ status: "playing", targetId: ID }));
      expect(note()).toBeNull();
      act(() => player.set({ status: "paused", targetId: ID }));
      expect(note()).toHaveTextContent("Paused.");
      act(() => player.set({ status: "missing", targetId: ID }));
      expect(note()).toHaveTextContent(
        "This prayer cannot be prayed aloud, because part of its audio could not be made.",
      );
      act(() => vi.advanceTimersByTime(60_000));
      expect(note()).not.toBeNull();
      act(() => player.set({ status: "finished", targetId: ID }));
      expect(note()).toHaveTextContent("Finished.");
      act(() => vi.advanceTimersByTime(4_100));
      expect(note()).toBeNull();
      // The status region keeps it for a screen reader, which heard it once.
      expect(screen.getByRole("status")).toHaveTextContent("Finished.");
      // Another prayer's state is not shown here.
      act(() => player.set({ status: "paused", targetId: "prayer:our-father::" }));
      expect(note()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
