/**
 * The centred rows of the ≡ menu and, since 1.4, of Profile and Account management
 * (src/explore/MenuRows.tsx): a row may be a button, may delete, and may be busy; a row with none
 * of these is the menu's, as it was. How the menu itself behaves is in explore-menu.test.tsx.
 */
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { createRef } from "react";
import { StyleSheet, View } from "react-native";

import type { ViewRef } from "@/a11y";
import { MenuRows, type MenuRow } from "@/explore/MenuRows";
import { light } from "@/theme/tokens";

import { stands } from "./support/reader";

const flat = (s: unknown) => (StyleSheet.flatten(s as never) ?? {}) as Record<string, unknown>;
const hidden = { includeHiddenElements: true } as const;
/** A row's own style at rest (Focusable's style is a function of the press). */
const rowStyle = (row: { props: { style?: unknown } }) =>
  flat(
    typeof row.props.style === "function"
      ? (row.props.style as (s: { pressed: boolean }) => unknown)({ pressed: false })
      : row.props.style,
  );
const wordStyle = (testID: string, word: string) =>
  flat(within(screen.getByTestId(testID)).getByText(word).props.style);

const show = (...rows: MenuRow[]) => render(<MenuRows testIDPrefix="row" rows={rows} />);

it("a plain row is a link with no state: pressed once, it does its one thing", async () => {
  const onPress = jest.fn();
  await show({ key: "goals", label: "Goals", onPress });
  const row = screen.getByRole("link", { name: "Goals" });
  expect(row.props.testID).toBe("row-goals");
  // Nothing said after the word: no value, no hint, not "dimmed", not "selected", not "busy".
  expect(row.props.accessibilityValue?.text).toBeUndefined();
  expect(row.props.accessibilityHint).toBeUndefined();
  expect(Object.values(row.props.accessibilityState ?? {}).filter(Boolean)).toEqual([]);
  expect(screen.queryByTestId("row-goals-busy", hidden)).toBeNull();
  expect(screen.queryByTestId("row-goals-mark")).toBeNull();
  expect(wordStyle("row-goals", "Goals").color).toBe(light.ink);
  expect(rowStyle(row).opacity).toBeUndefined();
  await fireEvent.press(row);
  expect(onPress).toHaveBeenCalledTimes(1);
});

it('role "button": what acts where it stands is a button, drawn as every other row', async () => {
  const onPress = jest.fn();
  await show(
    { key: "account", label: "Account management", onPress: jest.fn() },
    { key: "out", testID: "account-sign-out", label: "Log out", role: "button", onPress },
  );
  const row = screen.getByRole("button", { name: "Log out" });
  // Its own test id, where a page needs one.
  expect(row.props.testID).toBe("account-sign-out");
  expect(screen.queryByTestId("row-out")).toBeNull();
  expect(rowStyle(row)).toEqual(rowStyle(screen.getByTestId("row-account")));
  expect(wordStyle("account-sign-out", "Log out")).toEqual(
    wordStyle("row-account", "Account management"),
  );
  await fireEvent.press(row);
  expect(onPress).toHaveBeenCalledTimes(1);
});

it('tone "danger": the word is in the app\'s red, and says itself what it does', async () => {
  await show(
    { key: "delete", label: "Delete account", role: "button", tone: "danger", onPress: jest.fn() },
    { key: "privacy", label: "Privacy Policy", onPress: jest.fn() },
  );
  const red = wordStyle("row-delete", "Delete account");
  const ink = wordStyle("row-privacy", "Privacy Policy");
  expect(red.color).toBe(light.errorText);
  expect(ink.color).toBe(light.ink);
  // The colour alone differs: the size, the weight and the centring are the list's.
  expect({ ...red, color: null }).toEqual({ ...ink, color: null });
  expect(screen.getByRole("button", { name: "Delete account" })).toBeTruthy();
});

it("busy: spoken as busy and dimmed, a spinner the screen reader skips, and no second press", async () => {
  const onPress = jest.fn();
  const row = { key: "out", label: "Log out", role: "button", onPress } as const;
  const { rerender } = await show(row);
  await fireEvent.press(screen.getByTestId("row-out"));
  expect(onPress).toHaveBeenCalledTimes(1);
  await rerender(<MenuRows testIDPrefix="row" rows={[{ ...row, busy: true }]} />);
  const busy = screen.getByRole("button", { name: "Log out" });
  expect(stands(busy)).toMatchObject({ busy: true });
  expect(busy).toBeDisabled();
  expect(rowStyle(busy).opacity).toBe(0.55);
  // The word stays whole beside the spinner, and wraps at large text.
  expect(within(busy).getByText("Log out").props.numberOfLines).toBeUndefined();
  expect(wordStyle("row-out", "Log out")).toMatchObject({ textAlign: "center", flexShrink: 1 });
  expect(screen.queryByTestId("row-out-busy")).toBeNull();
  expect(screen.getByTestId("row-out-busy", hidden)).toBeTruthy();
  await fireEvent.press(busy);
  expect(onPress).toHaveBeenCalledTimes(1);
  // Over (it failed, say): an ordinary row again.
  await rerender(<MenuRows testIDPrefix="row" rows={[row]} />);
  expect(stands(screen.getByTestId("row-out")).busy).toBeFalsy();
  expect(screen.getByTestId("row-out")).toBeEnabled();
  expect(screen.queryByTestId("row-out-busy", hidden)).toBeNull();
});

it("every row is at least 60 high (44 pt and 48 dp at the least), grows with its words, and is set apart by one faint line", async () => {
  await show(
    { key: "a", label: "Goals", onPress: jest.fn() },
    { key: "b", label: "Delete account", tone: "danger", role: "button", onPress: jest.fn() },
    { key: "c", label: "Log out", busy: true, role: "button", onPress: jest.fn() },
  );
  for (const id of ["row-a", "row-b", "row-c"]) {
    const style = rowStyle(screen.getByTestId(id));
    expect(style.minHeight).toBe(60);
    expect(style.height).toBeUndefined();
    expect(style.alignItems).toBe("center");
  }
  // The rows stand in one list, each in a box of its own with the line above it.
  const list = screen.getByTestId("row-a").parent!.parent!;
  expect(list.props.accessibilityRole).toBe("list");
  const lines = list.children.flatMap((row) =>
    typeof row === "string"
      ? []
      : row.children.filter((c) => typeof c !== "string" && flat(c.props.style).height === 1),
  );
  // Between the rows only: none over the first, none under the last.
  expect(lines).toHaveLength(2);
});

it("landingKey: the page gets a hold of that row, and of no other", async () => {
  const landing = createRef<ViewRef>();
  await render(
    <View>
      <MenuRows
        testIDPrefix="row"
        landingKey="b"
        landingRef={landing}
        rows={[
          { key: "a", label: "Goals", onPress: jest.fn() },
          { key: "b", label: "Delete account", role: "button", onPress: jest.fn() },
        ]}
      />
    </View>,
  );
  expect((landing.current as unknown as { props: { testID: string } }).props.testID).toBe("row-b");
});
