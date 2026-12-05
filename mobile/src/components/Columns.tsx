import type { ReactNode } from "react";
import { ScrollView, View, type ViewStyle } from "react-native";

import { useWindowClass, type WindowClass } from "@/theme";
import { space } from "@/theme/tokens";

/**
 * How two panes share a wide window. `leftWidth` fixes the left pane (Calendar's month 340,
 * Profile's 360); otherwise the panes share the width by `leftFlex` : `rightFlex` (Today's
 * readings 1.6 : 1), each within its min/max.
 */
export type ColumnsSpec = {
  left: ReactNode;
  right: ReactNode;
  leftWidth?: number;
  leftFlex?: number;
  rightFlex?: number;
  leftMaxWidth?: number;
  rightMinWidth?: number;
  rightMaxWidth?: number;
  /** The smallest window class that shows two panes (default medium). */
  minClass?: Exclude<WindowClass, "compact">;
};

/** Pure and tested: whether two panes are shown, for the window and the text size. */
export function columnsShown(
  windowClass: WindowClass,
  multiColumn: boolean,
  minClass: Exclude<WindowClass, "compact"> = "medium",
): boolean {
  if (!multiColumn) return false;
  return minClass === "expanded" ? windowClass === "expanded" : windowClass !== "compact";
}

/**
 * Two panes side by side on a wide window (DESIGN-1.1 §2.1, C5), else one after the other.
 * The reading order is the same either way: the whole left pane, then the right one, so a
 * screen reader meets the content in the order a phone shows it.
 *
 * With `fill` (Screen scroll="fill", the Parish website on tablets) the panes take the whole
 * height: the right one stretches (the web view fills it) and the left one scrolls by itself.
 */
export function Columns({
  spec,
  testID,
  fill = false,
}: {
  spec: ColumnsSpec;
  testID?: string;
  fill?: boolean;
}) {
  const { windowClass, multiColumn } = useWindowClass();
  if (!columnsShown(windowClass, multiColumn, spec.minClass)) {
    return (
      <>
        {spec.left}
        {spec.right}
      </>
    );
  }
  const left: ViewStyle =
    spec.leftWidth != null
      ? { width: spec.leftWidth }
      : { flex: spec.leftFlex ?? 1.6, maxWidth: spec.leftMaxWidth };
  const right: ViewStyle = {
    flex: spec.rightFlex ?? 1,
    minWidth: spec.rightMinWidth,
    maxWidth: spec.rightMaxWidth,
  };
  return (
    <View
      testID={testID ?? "columns"}
      style={{
        flexDirection: "row",
        alignItems: fill ? "stretch" : "flex-start",
        justifyContent: "center",
        // Each pane keeps its own 16 pt gutters: 8 more between them reads as one gap.
        gap: space.tight,
        ...(fill ? { flex: 1 } : null),
      }}
    >
      {fill ? (
        // A ScrollView grows by default (flexGrow 1): a pane of a set width must not, or it
        // takes half of the room the other pane should have (the Parish website's pane).
        <ScrollView
          style={[left, spec.leftWidth != null ? { flexGrow: 0, flexShrink: 0 } : null]}
          testID="column-left"
        >
          {spec.left}
        </ScrollView>
      ) : (
        <View style={left} testID="column-left">
          {spec.left}
        </View>
      )}
      <View style={right} testID="column-right">
        {spec.right}
      </View>
    </View>
  );
}
