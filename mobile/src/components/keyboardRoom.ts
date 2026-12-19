import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

/**
 * Pure and tested: how far what ends at the window's bottom must end higher for the Android
 * keyboard. `shrank` is how much shorter the page is with the keyboard up than without (the window
 * resizes for it on some Androids and not on others): when it shrank by about the keyboard's
 * height nothing is needed; else the keyboard's height and `navigationBar`, the system bar under
 * the keyboard, which React Native's keyboard height leaves out (the journal's formatting bar,
 * 1.3: lifted by the keyboard alone, it sat that much behind the keyboard).
 */
export function barLift(keyboard: number, shrank: number, navigationBar = 0): number {
  if (keyboard <= 0) return 0;
  return shrank >= keyboard * 0.6 ? 0 : keyboard + navigationBar;
}

/**
 * True inside what already ends its page at the keyboard's top (the journal's FormatBarHost): a
 * page there is not lifted a second time, not even for the moment before its new height comes.
 */
export const KeyboardRoomTaken = createContext(false);

/**
 * Android (1.5 round 5, tablet F4): how far a page's content must end above the window's bottom
 * while the keyboard is up, as barLift says. The window is not made shorter for the keyboard
 * there (edge to edge), so a page went on under it: on a tablet held sideways Log in stood behind
 * the keyboard and the page could not be scrolled to it. `noteHeight` is told the page's height
 * each time it is laid out. Elsewhere (iOS insets its scroll views by itself) always 0.
 */
export function useKeyboardLift(navigationBar: number): {
  lift: number;
  noteHeight: (height: number) => void;
} {
  const taken = useContext(KeyboardRoomTaken);
  const android = Platform.OS === "android" && !taken;
  const [keyboard, setKeyboard] = useState(0);
  const [heights, setHeights] = useState({ full: 0, now: 0 });
  useEffect(() => {
    if (!android) return undefined;
    const show = Keyboard.addListener("keyboardDidShow", (e) =>
      setKeyboard(e.endCoordinates?.height ?? 0),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [android]);
  const noteHeight = useCallback(
    (h: number) =>
      setHeights((was) => {
        // The page's height with no keyboard is the tallest it has been.
        const full = keyboard === 0 || h > was.full ? h : was.full;
        return full === was.full && h === was.now ? was : { full, now: h };
      }),
    [keyboard],
  );
  const shrank = heights.full > 0 ? heights.full - heights.now : 0;
  return { lift: android ? barLift(keyboard, shrank, navigationBar) : 0, noteHeight };
}
