import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

/**
 * 1.5 round 4, round 3 (Pixel, verify r4-polish r2): the app out of TalkBack's reach for a moment.
 * Set as my parish takes away the page it was pressed on, and TalkBack's cursor with it; the
 * Parish tab comes, and while it waits for its parish's details (and the heading that comes with
 * them: naming.ts `coming`), TalkBack puts its cursor on the first thing it finds and says it
 * (the header's Back and what it does, cut off when the name came). Meanwhile nothing of the app
 * can be stood on (app/_layout.tsx), so TalkBack says nothing until the page is named. Android
 * only: VoiceOver says nothing of its own then.
 */
const holds = new Set<object>();
const hearing = new Set<() => void>();

const told = () => {
  for (const heard of [...hearing]) heard();
};

/**
 * Out of TalkBack's reach until the returned end is called (once is enough), and `maxMs` at most.
 * Android only (elsewhere nothing happens).
 */
export function hush(maxMs: number): () => void {
  if (Platform.OS !== "android") return () => undefined;
  const hold = {};
  holds.add(hold);
  if (holds.size === 1) told();
  let id: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    clearTimeout(id);
    if (!holds.delete(hold)) return;
    if (holds.size === 0) told();
  };
  id = setTimeout(end, maxMs);
  return end;
}

/** Whether the app is out of TalkBack's reach now. */
export function hushedNow(): boolean {
  return holds.size > 0;
}

const listen = (heard: () => void) => {
  hearing.add(heard);
  return () => void hearing.delete(heard);
};

/** For a component: whether the app is out of TalkBack's reach now; it draws again as that changes. */
export function useHushed(): boolean {
  return useSyncExternalStore(listen, hushedNow, hushedNow);
}

/** Tests only: nothing holds the app out of reach. */
export function forgetHushes(): void {
  if (!holds.size) return;
  holds.clear();
  told();
}
