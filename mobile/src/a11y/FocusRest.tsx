import { memo } from "react";
import { Platform, View } from "react-native";

import { useScreenReaderOn } from "./index";

/**
 * 1.5 round 4, round 3 (Pixel, verify r4-polish r2): where Android's input focus rests while
 * TalkBack is on. Android hands the input focus to a view of its own choosing whenever the view
 * holding it goes (a tab's page taken off the screen with its search field focused) or a page
 * comes on while nothing holds it, and TalkBack says each view that takes it and puts its own
 * cursor there: bits of the page being left ("Today's Scripture Readings" twice, the search
 * field's "Search by name, city or postal code"), then "Explore. Tab" (the first view left once
 * that page had gone), before the new page's name, when Saved or My Parish was opened from
 * Explore or a parish was set as My Parish from it.
 *
 * This one-point view comes first among the app's views, so Android gives it the input focus
 * whenever it looks for a view to give it to, and it takes the input focus as it comes (while
 * nothing else holds it, nothing else is offered it). TalkBack is told nothing of it (out of its
 * reach) and never goes to it (nothing of it can be seen). A field the member focuses takes the
 * input focus as before, and gives it back here when it goes. With TalkBack off it is not there:
 * nothing changes for a keyboard, Switch Access or anyone else. iPhone and iPad have no such
 * focus.
 */
export const FocusRest = memo(function FocusRest() {
  const readerOn = useScreenReaderOn();
  if (Platform.OS !== "android" || !readerOn) return null;
  return (
    <View
      // Takes the input focus as it is made (React Native's own way, the view made focusable).
      hasTVPreferredFocus
      collapsable={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
      testID="focus-rest"
      // A view with no size never takes the input focus; one that cannot be seen is never
      // TalkBack's.
      style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0 }}
    />
  );
});
