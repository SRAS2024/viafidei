/**
 * Offline (1.5, design A+): one line, under the bar of every page, while the phone is offline:
 * "You're offline. Showing saved copies." It stands still (no motion), says itself to the screen
 * reader as one plain text when it is reached (right after the bar), grows with the text up to
 * 200 %, and is never a button. Going offline while the app is used is said once, for the whole
 * app (OfflineVoice), not by every page that shows the line; coming back too. Opened offline, the
 * page in front says for itself what it has (offline.nothingSaved), and the line is there to read.
 */
import { useSegments } from "expo-router";
import { useEffect, useRef } from "react";
import { useWindowDimensions, View } from "react-native";
import Svg, { Line, Path } from "react-native-svg";
import { create } from "zustand";

import { announce } from "@/a11y";
import { usePlayer } from "@/audio";
import { isActiveState } from "@/audio/nowPraying";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { border, space } from "@/theme/tokens";
import { useConnection } from "./network";

/** A cloud with a stroke through it, in the website's line style; decorative (the words say it). */
function NoCloud({ size, color }: { size: number; color: string }) {
  const p = {
    stroke: color,
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  return (
    <Svg
      testID="offline-line-cloud"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      aria-hidden
    >
      <Path d="M7.5 18.5H17a4 4 0 0 0 1.2-7.8 6 6 0 0 0-10.9-2.4A4.6 4.6 0 0 0 7.5 18.5z" {...p} />
      <Line x1="4" y1="3.5" x2="20" y2="20.5" {...p} />
    </Svg>
  );
}

/** The line itself, while the phone is offline; nothing otherwise. */
export function OfflineLine() {
  const t = useT();
  const offline = useConnection((s) => s.offline);
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  if (!offline) return null;
  const text = t("offline.line");
  return (
    <View
      testID="offline-line"
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.tight,
        paddingVertical: space.tight,
        paddingHorizontal: space.gutter,
        backgroundColor: colors.paperWarm,
        borderBottomWidth: border.hairline,
        borderBottomColor: colors.rule,
      }}
    >
      <NoCloud size={Math.round(18 * Math.min(fontScale, 2))} color={colors.inkSoft} />
      <Text variant="meta" weight="medium" tone="soft" style={{ flexShrink: 1 }}>
        {text}
      </Text>
    </View>
  );
}

/** The pages a prayer is prayed on (an item's page in these sections, an Hour). */
const PRAYED_ON: ReadonlySet<string> = new Set([
  "prayers",
  "novenas",
  "devotions",
  "guides",
  "hours",
]);

/** Pure and tested: whether the route `segments` are a page that a prayer is prayed on. */
export function prayedOn(segments: readonly string[]): boolean {
  const at = segments.length - 2;
  return at >= 0 && PRAYED_ON.has(segments[at]!) && /^\[.+\]$/.test(segments[at + 1]!);
}

/**
 * The pages in front now that say for themselves that the phone is offline, with what to do there
 * (1.5: My Parish's card when its website could not be reached for want of a connection, "You're
 * offline. Connect to the internet and try again.").
 */
const pagesSayingIt = create<{ count: number }>(() => ({ count: 0 }));

/**
 * While `saying`, the page in front says for itself that the phone is offline. Going offline then
 * counts as told: OfflineVoice does not say it again over that page's words (two "You're offline"
 * in a row would only be said twice), nor elsewhere afterwards, nor that it is back. Pure
 * bookkeeping: nothing is drawn or said here.
 */
export function useSaysOfflineItself(saying: boolean): void {
  useEffect(() => {
    if (!saying) return undefined;
    pagesSayingIt.setState((s) => ({ count: s.count + 1 }));
    return () => pagesSayingIt.setState((s) => ({ count: s.count - 1 }));
  }, [saying]);
}

/** The app's own line has said that the phone is offline, and not yet that it is back. */
const appSaidIt = create<{ said: boolean }>(() => ({ said: false }));

/**
 * True while the app's own line (OfflineVoice) has said that the phone is offline and not yet that
 * it is back: a page whose own offline words would only say it again keeps them to be read
 * (1.5 review, PARISH-2: My Parish's card).
 */
export function useOfflineSaidByApp(): boolean {
  return appSaidIt((s) => s.said);
}

/**
 * Says, once for the whole app, that the phone has gone offline while it was used, and then that
 * it is back: politely, behind what is being said and never over the name of a page
 * (src/a11y/voice.ts), and never over a prayer: on a prayer's page, or while Pray along prays, it
 * waits, and what is over by then is not said at all. Where the page in front says for itself that
 * the phone is offline (useSaysOfflineItself), that is the telling: nothing more is said of it.
 * Mounted once, in the root layout; it draws nothing.
 */
export function OfflineVoice() {
  const t = useT();
  const { offline, sinceLaunch } = useConnection();
  const segments = useSegments() as readonly string[];
  const praying = usePlayer((s) => isActiveState(s.state));
  const overAPrayer = praying || prayedOn(segments);
  const pageSaysIt = pagesSayingIt((s) => s.count > 0);
  /** "You're offline" has been said, and not yet that it is back. */
  const told = useRef(false);
  /** The page in front said it for itself, this time the phone is offline. */
  const toldByPage = useRef(false);
  // Nothing has been said yet in this run.
  useEffect(() => appSaidIt.setState({ said: false }), []);
  useEffect(() => {
    if (overAPrayer) return;
    if (offline && !sinceLaunch && !told.current && !toldByPage.current) {
      if (pageSaysIt) {
        toldByPage.current = true;
        return;
      }
      told.current = true;
      appSaidIt.setState({ said: true });
      announce(t("offline.line"));
    } else if (!offline) {
      toldByPage.current = false;
      if (!told.current) return;
      told.current = false;
      appSaidIt.setState({ said: false });
      announce(t("offline.backOnline"));
    }
    // Only a change is said: the language changing meanwhile says nothing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline, sinceLaunch, overAPrayer, pageSaysIt]);
  return null;
}
