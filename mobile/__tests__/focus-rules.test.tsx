/**
 * The one focus and announcement rule (DESIGN-1.1 §9.1-4), S3's acceptance test: heading
 * focus at 450 ms after any navigation, then the outcome at 750 ms; Back returns focus to
 * the element that was pressed; a field error after a submit is spoken with the field's
 * name and is not announced. Each test fails on 854fe4ed.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { createRef, useRef } from "react";
import { AccessibilityInfo, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { ViewRef } from "@/a11y";

import { announceAfterClosing, returnTargetOnLeave } from "@/a11y";
import {
  Button,
  Focusable,
  Screen,
  Text,
  TextField,
  useScreenFocus,
  useScreenHandle,
} from "@/components";

/** Focus and blur of the one screen, driven by the test (a push, Back, a modal closing). */
const mockFocus = {
  entries: new Set<{ cb: () => void | (() => void); cleanup: void | (() => void) }>(),
  blur() {
    for (const e of this.entries) {
      if (typeof e.cleanup === "function") e.cleanup();
      e.cleanup = undefined;
    }
  },
  focus() {
    for (const e of this.entries) e.cleanup = e.cb();
  },
};
jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useSegments: () => [],
    useRouter: () => ({
      push: jest.fn(),
      navigate: jest.fn(),
      back: jest.fn(),
      replace: jest.fn(),
      dismissTo: jest.fn(),
      canGoBack: () => true,
    }),
    useFocusEffect: (cb: () => void | (() => void)) =>
      React.useEffect(() => {
        const entry = { cb, cleanup: cb() };
        mockFocus.entries.add(entry);
        return () => {
          if (typeof entry.cleanup === "function") entry.cleanup();
          mockFocus.entries.delete(entry);
        };
      }, [cb]),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

let focusSpy: jest.SpyInstance;
let sayIos: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  focusSpy = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
  sayIos = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
});
afterEach(() => {
  focusSpy.mockRestore();
  sayIos.mockRestore();
  jest.useRealTimers();
  mockFocus.entries.clear();
});

const heading = createRef<ViewRef>();
const row = createRef<ViewRef>();

function Hub({ withRow = true }: { withRow?: boolean }) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <Screen title="Prayers" titleHidden headingRef={heading}>
        <View ref={heading} accessible accessibilityRole="header">
          <Text>Prayers</Text>
        </View>
        {withRow ? (
          <Focusable
            ref={row}
            testID="row-saints"
            accessibilityRole="link"
            accessibilityLabel="Saints"
            // The press opens the list: the screen is left at once.
            onPress={() => mockFocus.blur()}
          />
        ) : null}
        <Focusable
          testID="row-quiet"
          accessibilityRole="button"
          accessibilityLabel="Stays here"
          onPress={() => undefined}
        />
      </Screen>
    </SafeAreaProvider>
  );
}

async function settle(ms: number) {
  await act(async () => jest.advanceTimersByTime(ms));
}

const lastFocused = () => focusSpy.mock.calls.at(-1)?.[0];

describe("after a navigation the heading is focused at 450 ms", () => {
  it("first appearance: the heading, not before 450 ms", async () => {
    await render(<Hub />);
    await settle(449);
    expect(focusSpy).not.toHaveBeenCalled();
    await settle(1);
    expect(lastFocused()).toBe(heading.current);
  });
});

describe("Back returns focus to what was pressed", () => {
  it("a row that opened a page has the focus again when the page is closed", async () => {
    await render(<Hub />);
    await settle(450);
    await fireEvent.press(screen.getByTestId("row-saints"));
    // The list is open; Back comes later.
    await settle(3000);
    focusSpy.mockClear();
    await act(async () => mockFocus.focus());
    await settle(450);
    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(lastFocused()).toBe(row.current);
  });

  it("a press long before the screen was left does not count: the heading", async () => {
    await render(<Hub />);
    await settle(450);
    await fireEvent.press(screen.getByTestId("row-quiet"));
    await settle(1500);
    await act(async () => mockFocus.blur());
    focusSpy.mockClear();
    await act(async () => mockFocus.focus());
    await settle(450);
    expect(lastFocused()).toBe(heading.current);
  });

  it("an element that is gone when the screen comes back: the heading", async () => {
    const r = await render(<Hub />);
    await settle(450);
    await fireEvent.press(screen.getByTestId("row-saints"));
    await r.rerender(<Hub withRow={false} />);
    focusSpy.mockClear();
    await act(async () => mockFocus.focus());
    await settle(450);
    expect(lastFocused()).toBe(heading.current);
  });

  it("only a press within a second before leaving names the element", () => {
    const ref = createRef<ViewRef>();
    expect(returnTargetOnLeave({ ref, at: 1000 }, 1900)).toBe(ref);
    expect(returnTargetOnLeave({ ref, at: 1000 }, 2001)).toBeNull();
    expect(returnTargetOnLeave(null, 1000)).toBeNull();
  });
});

describe("the outcome is said after the heading, never over it", () => {
  /** A component drawn inside the Screen uses useScreenFocus. */
  function LogOut() {
    const focus = useScreenFocus();
    return (
      <Button
        label="Log out"
        onPress={() => {
          // The pressed button is gone with the account: the heading, then the outcome.
          focus?.focusHeading();
          announceAfterClosing("You're signed out.");
        }}
      />
    );
  }
  /** The component that draws the Screen uses a handle. */
  function SignOut({ viaHandle = false }: { viaHandle?: boolean }) {
    const handle = useScreenHandle();
    const title = useRef<ViewRef>(null);
    return (
      <Screen title="Profile" titleHidden headingRef={title} handle={handle}>
        <View ref={title} accessible accessibilityRole="header">
          <Text>Profile</Text>
        </View>
        {viaHandle ? (
          <Button
            label="Log out"
            onPress={() => {
              handle.focusHeading();
              announceAfterClosing("You're signed out.");
            }}
          />
        ) : (
          <LogOut />
        )}
      </Screen>
    );
  }

  it.each([false, true])(
    "heading at 450 ms, then the announcement at 750 ms (handle: %s)",
    async (viaHandle) => {
      await render(
        <SafeAreaProvider initialMetrics={METRICS}>
          <SignOut viaHandle={viaHandle} />
        </SafeAreaProvider>,
      );
      await settle(450);
      focusSpy.mockClear();
      await fireEvent.press(screen.getByRole("button", { name: "Log out" }));
      await settle(449);
      expect(focusSpy).not.toHaveBeenCalled();
      await settle(1);
      expect(focusSpy).toHaveBeenCalledTimes(1);
      expect(sayIos).not.toHaveBeenCalled();
      await settle(300);
      expect(sayIos).toHaveBeenCalledWith("You're signed out.", { queue: true });
      expect(focusSpy.mock.invocationCallOrder[0]).toBeLessThan(sayIos.mock.invocationCallOrder[0]);
    },
  );
});

describe("a field error after a submit", () => {
  it("is spoken with the field's name and is not a live region (focus moves to the field)", async () => {
    await render(
      <TextField
        label="Password"
        hint="At least 8 characters."
        error="That password is not right."
        liveError={false}
        value=""
        onChangeText={jest.fn()}
        testID="pw"
      />,
    );
    const field = screen.getByLabelText("Password, That password is not right.");
    expect(field.props.accessibilityHint).toBe("At least 8 characters.");
    expect(field.props["aria-invalid"]).toBe(true);
    const line = screen.getByTestId("pw-error", { includeHiddenElements: true });
    expect(line.props.accessibilityLiveRegion).toBe("none");
    expect(line.props.accessibilityElementsHidden).toBe(true);
  });

  it("an error shown while typing keeps the polite live region (1.0)", async () => {
    await render(
      <TextField
        label="Email"
        error="Enter an email address."
        value="x"
        onChangeText={jest.fn()}
        testID="em"
      />,
    );
    expect(screen.getByLabelText("Email").props.accessibilityHint).toBe("Enter an email address.");
    expect(screen.getByTestId("em-error").props.accessibilityLiveRegion).toBe("polite");
  });
});
