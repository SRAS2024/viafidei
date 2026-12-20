import { createContext, use, useLayoutEffect, useState } from "react";
import { useWindowDimensions } from "react-native";

/**
 * 1.5 round 5 (iPad F4, tablet F6): where a page's own room stands across the window, for what
 * it opens over the whole window (a sheet, the sacrament card), which centres on it and not on the
 * window. Beside the iPad's sidebar or the Android rail the window's middle is not the page's: the
 * card and the sheets stood 48 dp (Android) to 140 pt (iPad) left of the column they belong to.
 * The dimming still covers the whole window.
 */
export type Band = { left: number; width: number };

/** Measures the page's band in the window and gives it to `then` (not at all if it cannot). */
export type PageBand = (then: (band: Band) => void) => void;

/** Given by each page (Screen) to what it opens. */
export const PageBandContext = createContext<PageBand | null>(null);

/**
 * Pure and tested: a page's room in the window, from its frame there, less the edges something
 * covers (`insets`: the iPad's sidebar is the page's left inset; the Android rail stands beside
 * the page, so the page's frame starts after it).
 */
export function bandOf(
  frame: { x: number; width: number },
  insets: { left: number; right: number },
): Band {
  return {
    left: frame.x + insets.left,
    width: Math.max(0, frame.width - insets.left - insets.right),
  };
}

/**
 * Pure and tested: the side padding that brings what a full-window layer centres onto `band`, in
 * a window `windowWidth` wide. None without a band, or with one that does not lie in the window.
 */
export function bandPadding(
  band: Band | null,
  windowWidth: number,
): { paddingLeft: number; paddingRight: number } {
  const none = { paddingLeft: 0, paddingRight: 0 };
  if (!band || band.width <= 0 || windowWidth <= 0) return none;
  const left = Math.round(band.left);
  const right = Math.round(windowWidth - band.left - band.width);
  if (left < 0 || right < 0 || left + right >= windowWidth) return none;
  return { paddingLeft: left, paddingRight: right };
}

/**
 * For a window opened over the page: the page's band, measured as the window opens and again as
 * the window turns or is resized; null until it is known (and outside a page), when the whole
 * window is the room, as before. It stays as it was while the window closes, so nothing moves as
 * it fades.
 */
export function usePageBand(open: boolean): Band | null {
  const measure = use(PageBandContext);
  const { width, height } = useWindowDimensions();
  const [band, setBand] = useState<Band | null>(null);
  useLayoutEffect(() => {
    if (!open || !measure) return undefined;
    let live = true;
    measure((b) => {
      if (live) setBand(b);
    });
    return () => {
      live = false;
    };
  }, [open, measure, width, height]);
  return measure ? band : null;
}
