/**
 * Where the one pray-along player stands for the rest of the app (DESIGN-1.1 §4.7): whether
 * the global "Now praying" mini-player is shown, and which page it opens.
 *
 * The mini-player is shown while a prayer is preparing, praying (or waiting for the network)
 * or paused, and that prayer's own in-page player is not on the focused screen: each in-page
 * player registers itself while its screen is focused.
 */
import { create } from "zustand";

import type { PlayerState, PrayAlongTarget, Snapshot } from "./engine";

/** The states in which a prayer is under way (Stop ends it; finished, stopped and error do not count). */
const ACTIVE: ReadonlySet<PlayerState> = new Set(["preparing", "playing", "waiting", "paused"]);

export function isActiveState(state: PlayerState): boolean {
  return ACTIVE.has(state);
}

type NowPrayingState = {
  /** The in-page players on the focused screen, by target key (a count: a page may hold two). */
  onScreen: Record<string, number>;
  /** The page the prayer under way was started from (a plain path, "/prayers/hail-mary"). */
  origin: { key: string; path: string } | null;
};

export const useNowPrayingStore = create<NowPrayingState>(() => ({ onScreen: {}, origin: null }));

/** An in-page player for `key` is on the focused screen until the returned function is called. */
export function registerOnScreen(key: string): () => void {
  useNowPrayingStore.setState((s) => ({
    onScreen: { ...s.onScreen, [key]: (s.onScreen[key] ?? 0) + 1 },
  }));
  let done = false;
  return () => {
    if (done) return;
    done = true;
    useNowPrayingStore.setState((s) => {
      const n = (s.onScreen[key] ?? 1) - 1;
      const next = { ...s.onScreen };
      if (n > 0) next[key] = n;
      else delete next[key];
      return { onScreen: next };
    });
  };
}

/** Pure and tested: whether the mini-player shows, for the player's state and what is on screen. */
export function nowPrayingVisible(
  snap: Pick<Snapshot, "key" | "state">,
  onScreen: Readonly<Record<string, number>>,
): boolean {
  if (!snap.key || !isActiveState(snap.state)) return false;
  return !onScreen[snap.key];
}

/** Pure and tested: the page of a pray-along target (the Rosary's set is prayed from its guide). */
export function pathForTarget(target: PrayAlongTarget): string | null {
  const slug = target.slug ? encodeURIComponent(target.slug) : null;
  switch (target.kind) {
    case "prayer":
      return slug ? `/prayers/${slug}` : null;
    case "novena":
      return slug ? `/novenas/${slug}` : null;
    case "guide":
      return slug ? `/guides/${slug}` : null;
    case "rosary":
      return "/guides/how-to-pray-the-rosary";
    default:
      return null;
  }
}

/**
 * Pure and tested: a target read back from its key (engine.targetKey). The key names no language
 * (1.5); the language a 1.4 key ended with is passed over: the prayer is the same prayer.
 */
export function targetFromKey(key: string): PrayAlongTarget | null {
  const [kind, slug, day, set] = key.split("|");
  if (kind !== "prayer" && kind !== "novena" && kind !== "rosary" && kind !== "guide") return null;
  return {
    kind,
    slug: slug || undefined,
    day: day ? Number(day) : undefined,
    set: set || undefined,
  };
}

/** Notes the page a prayer was started from, so the mini-player can open it again. */
export function noteOrigin(key: string, path: string | null): void {
  useNowPrayingStore.setState({ origin: path ? { key, path } : null });
}

/** The page to open for the prayer under way: where it was started, else its own page. */
export function originFor(key: string | null): string | null {
  if (!key) return null;
  const o = useNowPrayingStore.getState().origin;
  if (o && o.key === key) return o.path;
  const target = targetFromKey(key);
  return target ? pathForTarget(target) : null;
}
