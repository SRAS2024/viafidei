/**
 * Round 5, lane offline (iPad F4, the offline line's part; Android tablet F6): beside the iPad's
 * sidebar in landscape, the offline line's words stood centred on the whole window, not on the
 * page beside it. The sidebar covers the window's leading edge (it is the left inset, as the bar
 * and the page's column keep it clear: columnFrame); the line keeps it clear too, so its words are
 * centred over the page's column. Its colour still runs under the whole bar.
 */
import { act, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { columnFrame } from "@/components/Screen";
import { useConnection } from "@/offline/network";
import { OfflineLine } from "@/offline/OfflineLine";
import { layout, space } from "@/theme/tokens";

const line = (insets: { left: number; right: number }) => (
  <SafeAreaInsetsContext value={{ top: 0, bottom: 0, ...insets }}>
    <OfflineLine />
  </SafeAreaInsetsContext>
);

/** Where the line's words are centred, in a window `width` wide: the middle of its padded box. */
function wordsCentre(width: number): number {
  const style = StyleSheet.flatten(screen.getByTestId("offline-line").props.style);
  expect(style.justifyContent).toBe("center");
  const left = Number(style.paddingLeft ?? style.paddingHorizontal ?? 0);
  const right = Number(style.paddingRight ?? style.paddingHorizontal ?? 0);
  return (left + (width - right)) / 2;
}
const columnCentre = (width: number, insets: { left: number; right: number }) => {
  const { width: w, marginLeft } = columnFrame(width, insets, layout.column);
  return marginLeft + w / 2;
};

beforeEach(() => useConnection.setState({ offline: true }));
afterEach(() => useConnection.setState({ offline: false }));

it.each([
  ["iPad landscape beside the sidebar (1180 pt, 280 pt sidebar)", 1180, { left: 280, right: 0 }],
  ["iPad landscape, the other way round (a right inset)", 1180, { left: 0, right: 280 }],
  ["iPhone landscape, the cut-out on each side", 874, { left: 62, right: 62 }],
  [
    "an Android tablet beside its rail (the page is the window's rest; no inset)",
    1200,
    { left: 0, right: 0 },
  ],
])("%s: the words stand centred over the page's column", async (_, width, insets) => {
  await act(async () => void render(line(insets)));
  expect(wordsCentre(width)).toBe(columnCentre(width, insets));
  // The gutter is kept inside what is left, as before.
  const style = StyleSheet.flatten(screen.getByTestId("offline-line").props.style);
  expect(style.paddingLeft).toBe(insets.left + space.gutter);
  expect(style.paddingRight).toBe(insets.right + space.gutter);
});
