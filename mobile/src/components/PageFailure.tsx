import { useEffect, type RefObject } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { focusScreenReaderOn, type ViewRef } from "@/a11y";
import { asksAgain, hasComeByItself } from "@/api/again";
import type { ApiError } from "@/api/errors";
import type { ResourceState } from "@/api/hooks";
import type { ApiErrorCode } from "@/api/types";
import { usePageNavigation } from "@/explore/navigation";
import { useT, type MessageKey } from "@/i18n";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { useScreenFocus } from "./Screen";

type Failure = Pick<ApiError, "code" | "retryAfter">;

/** Asked for again, the website would answer the same. */
const FINAL: ReadonlySet<ApiErrorCode> = new Set(["not_found", "withdrawn"]);

/** Pure and tested: the heading of a page that could not be shown and has no name to show. */
export function pageFailureTitle(code: ApiErrorCode): MessageKey {
  if (code === "offline") return "offline.title";
  return code === "not_found" ? "notFound.title" : "error.title";
}

/** Pure and tested: why something of the website's is not shown. */
export function notShownBecause(
  error: Failure,
  otherwise: MessageKey = "error.generic",
): MessageKey {
  switch (error.code) {
    case "offline":
      return "offline.nothingSaved";
    case "not_found":
      return "notFound.body";
    case "withdrawn":
      return "error.withdrawn";
    case "rate_limited":
      return asksAgain(error) ? "error.busyNow" : "site:auth.error.rateLimited";
    default:
      return otherwise;
  }
}

/**
 * Why a page of the website's (an item, its sources, a list, a day, …) could not be shown: the same
 * words wherever it is opened, and Try again where asking again can help. The button goes as the
 * page is asked for again, and the notice when the page has come by itself (src/api/again.ts), so
 * the screen reader is put on the page's heading then.
 */
export function PageFailure({
  error,
  reload,
  otherwise,
  heading,
  testID,
}: {
  error: Failure;
  reload: () => void;
  /** The page's own words for a failure that has none of its own. */
  otherwise?: MessageKey;
  /**
   * For a part of a page (Home's day), and where the page says itself what has come (a search):
   * the screen reader is put here after Try again, and left where it is when the page comes by
   * itself.
   */
  heading?: RefObject<ViewRef | null>;
  testID?: string;
}) {
  const t = useT();
  const screen = useScreenFocus();
  const navigation = usePageNavigation();
  const whole = !heading;
  useEffect(
    () => () => {
      if (!whole || !hasComeByItself(error)) return;
      if (navigation?.isFocused?.() !== false) screen?.focusHeading(250);
    },
    [error, whole, navigation, screen],
  );
  return (
    <Notice
      live
      testID={testID}
      tone={error.code === "offline" ? "offline" : "error"}
      text={t(notShownBecause(error, otherwise))}
      action={
        FINAL.has(error.code) ? undefined : (
          <Button
            variant="secondary"
            label={t("error.retry")}
            onPress={() => {
              reload();
              if (heading) focusScreenReaderOn(heading, 250);
              else screen?.focusHeading(250);
            }}
          />
        )
      }
    />
  );
}

/**
 * Over a page that is this phone's copy, because the website's answer could not be had: why. Nothing
 * while it is (the page is the website's, or will be in a moment).
 */
export function SavedCopyNotice({
  of,
  style,
  testID,
}: {
  of: Pick<ResourceState<unknown>, "offline" | "outdated">;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const t = useT();
  if (!of.offline && !of.outdated) return null;
  return (
    <View style={style}>
      {of.offline ? (
        <Notice tone="offline" text={t("offline.showingSaved")} testID={testID} />
      ) : (
        <Notice tone="error" text={t("error.notUpdated")} testID={testID} />
      )}
    </View>
  );
}

/** Why the rows that Show more asked for did not come: it is pressed again for them. */
export function MoreFailed({ error }: { error: Pick<ApiError, "code"> | null }) {
  const t = useT();
  if (!error) return null;
  const text = error.code === "rate_limited" ? "site:auth.error.rateLimited" : "list.moreFailed";
  return <Notice tone="error" live text={t(text)} testID="more-failed" />;
}
