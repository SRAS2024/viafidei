import { useRef, type ReactElement } from "react";
import { Platform, View, type AccessibilityActionEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";

import {
  focusScreenReaderOn,
  goOnAfterActionsMenu,
  pageInFront,
  wordThenMove,
  type ViewRef,
} from "@/a11y";
import { spokenTogether } from "@/a11y/words";
import { getPlayer, namedNote, usePlayer, type LanguageNote, type PlayerState } from "@/audio";
import { togglePrayAlong } from "@/audio/magicTap";
import { nowPrayingVisible, originFor, useNowPrayingStore } from "@/audio/nowPraying";
import { useLanguageNoteHeard } from "@/audio/PrayAlongVoice";
import { languageNoteWords } from "@/audio/words";
import { useT, type Translate } from "@/i18n";
import { inTab, useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { radius, size, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { askToLandOnPlayer } from "./playerLanding";
import { Text } from "./Text";

/** True while the mini-player should be shown (DESIGN-1.1 §4.7). */
export function useNowPrayingVisible(): boolean {
  const key = usePlayer((s) => s.key);
  const state = usePlayer((s) => s.state);
  const onScreen = useNowPrayingStore((s) => s.onScreen);
  return nowPrayingVisible({ key, state }, onScreen);
}

/** Pure and tested: the state in a word, as the mini-player shows and says it. */
export function nowPrayingState(t: Translate, state: PlayerState): string {
  if (state === "paused") return t("player.paused");
  if (state === "preparing") return t("player.preparing");
  return t("player.praying");
}

/**
 * Pure and tested: what the mini-player tells of the prayer's language, the same words as under the
 * prayer's boxes (PrayAlongNote), while it is under way; "" when nothing is told.
 */
export function nowPrayingNote(
  t: Translate,
  state: PlayerState,
  note: Pick<LanguageNote, "kind" | "language" | "current"> | null,
): string {
  const underWay = state === "playing" || state === "waiting" || state === "paused";
  return note && underWay ? languageNoteWords(t, note) : "";
}

/**
 * Pure and tested: the one element's name ("Now praying, Hail Mary, praying"), and after it what
 * is told of the prayer's language, when anything is ("… praying. The prayer now goes on in
 * Latin."), each its own sentence in the reader's language (Chinese ends the first with 。).
 */
export function nowPrayingLabel(
  t: Translate,
  title: string,
  state: PlayerState,
  note = "",
): string {
  const name = [
    t("player.nowPraying"),
    title,
    nowPrayingState(t, state).toLocaleLowerCase(t.locale),
  ]
    .filter(Boolean)
    .join(", ");
  return spokenTogether(name, note);
}

/**
 * Pure and tested: what of the prayer's language the iOS 26 tab accessory draws in place of the
 * state, and what its spoken name ends with ("" when nothing). The accessory is one row: it draws a
 * note only while it explains why the prayer goes on as it does (being prepared, not to be had,
 * offline, no answer); once the prayer goes on in the new language ("now") the state ("Praying",
 * "Paused") is drawn again, and the name keeps "now" only until PrayAlongVoice has said it. The
 * bar (Android, iOS < 26) keeps its own note line and name as they are (nowPrayingNote).
 */
export function accessoryNote(
  words: string,
  note: Pick<LanguageNote, "kind"> | null,
  heard: boolean,
): { drawn: string; spoken: string } {
  if (!words || note?.kind !== "now") return { drawn: words, spoken: words };
  return { drawn: "", spoken: heard ? "" : words };
}

/**
 * 1.5.1 (iPhone r7 nit 7, r8 finding 2; round 2, iPhone finding 2): each part the eye and the
 * finger use (the title, Pause, Stop) is nothing for a screen reader, wherever the bar is hosted
 * (Screen's row, or either copy of the iOS 26 tab accessory): the bar is one named element and these
 * are its actions. Hidden on the part itself, not only on the row that holds them.
 * - iOS: no element, hidden, and no identifier either: XCUITest listed every part that had one as
 *   an unnamed "Other", hidden or not (the device scripts tap the parts by place).
 * - Android: TalkBack is kept off it; the part keeps its id (uiautomator) and stays focusable for a
 *   hardware keyboard (there `accessible` is the view's focusability too).
 */
/**
 * 1.5.1 round 4 (Pixel R2-2): the prayer chosen to go on from TalkBack's actions menu, while it
 * waits for TalkBack to be done (goOnAfterActionsMenu). The bar is named as praying meanwhile, so
 * its name does not change as the prayer goes on: TalkBack, resting on it, says a changed name, and
 * that would be over the prayer. Let go once anything else becomes of the prayer, or another of the
 * bar's actions is chosen.
 */
export const useGoingOn = create<{ key: string | null }>(() => ({ key: null }));
let letGoOn: (() => void) | null = null;
const goingOnNow = () => letGoOn !== null;
function letGo(): void {
  const off = letGoOn;
  letGoOn = null;
  off?.();
}
function goOnFromMenu(key: string, where: () => ViewRef | null, named: string): void {
  letGo();
  const cancel = goOnAfterActionsMenu(where, named, () => {
    const s = usePlayer.getState();
    if (s.state === "paused" && s.key === key) togglePrayAlong();
    letGo();
  });
  const unsubscribe = usePlayer.subscribe((s) => {
    if (s.state !== "paused" || s.key !== key) letGo();
  });
  letGoOn = () => {
    cancel();
    unsubscribe();
    useGoingOn.setState({ key: null });
  };
  useGoingOn.setState({ key });
}

export function nowPrayingPart(id: string, os: string = Platform.OS) {
  const ios = os === "ios";
  return {
    testID: ios ? undefined : id,
    accessible: ios ? false : undefined,
    importantForAccessibility: "no-hide-descendants",
    accessibilityElementsHidden: true,
  } as const;
}

/**
 * The global "Now praying" mini-player (DESIGN-1.1 §4.7; S3): shown only while a prayer is
 * preparing, praying or paused and its page is not on screen.
 * - "accessory": inside the iOS 26+ tab bar accessory (S1 mounts it only while visible); the
 *   system draws the glass capsule. In its inline placement (the tab bar minimized) only the
 *   title and Pause are drawn.
 * - "bar": Screen's own 56 pt row at the bottom (Android, iOS < 26), above the tab bar; the
 *   content ends above it, so nothing is covered.
 *
 * For the screen reader it is one element, "Now praying, Hail Mary, praying", with the
 * actions Pause (or Resume), Stop and Open prayer, and Magic Tap pauses and resumes. A double
 * tap opens the prayer, as a tap on its title does.
 *
 * What became of the prayer's language (the chips, Profile, the website: being prepared, now
 * here, not to be had) is shown here too, in the same words as under the prayer's boxes, so a
 * reader who changed it away from the prayer's page sees why it goes on as it does: in the bar on
 * a line of its own, in the accessory in place of the state while it explains why (once it is
 * "now", the state comes back: accessoryNote). The screen reader finds it at the end of the
 * element's name; it is said once, by PrayAlongVoice, never by the bar.
 */
export function NowPraying({ placement }: { placement: "accessory" | "bar" }): ReactElement | null {
  const visible = useNowPrayingVisible();
  if (!visible) return null;
  return placement === "accessory" ? <AccessoryPlacement /> : <NowPrayingView look="bar" />;
}

/** The accessory's two copies (regular and inline) come from the tab bar's own placement. */
function AccessoryPlacement() {
  // Required here only: the native tabs' hook exists inside NativeTabs.BottomAccessory alone.
  type Tabs = typeof import("expo-router/native-tabs");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { NativeTabs } = require("expo-router/native-tabs") as Tabs;
  const placement = NativeTabs.BottomAccessory.usePlacement();
  return <NowPrayingView look={placement === "inline" ? "inline" : "accessory"} />;
}

function NowPrayingView({ look }: { look: "bar" | "accessory" | "inline" }) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const router = useNav();
  const insets = useSafeAreaInsets();
  const key = usePlayer((s) => s.key);
  const title = usePlayer((s) => s.title);
  const state = usePlayer((s) => s.state);
  const languageNote = usePlayer((s) => s.note);
  const heard = useLanguageNoteHeard((s) => s.note !== null && s.note === languageNote);
  const words = nowPrayingNote(t, state, languageNote);
  // A note put right while the prayer plays: the element's name keeps the words it was told in
  // (LanguageNote.named), so TalkBack resting on the bar says nothing over the prayer; the eye
  // reads the words put right (the drawn line is hidden from the screen reader: no word either).
  const named = namedNote(languageNote);
  const namedWords = nowPrayingNote(t, state, named);
  const bar = look === "bar";
  const inline = look === "inline";
  // The bar keeps its note line; the accessory's one row draws the state again once it is "now".
  const { drawn: note, spoken } = bar
    ? { drawn: words, spoken: namedWords }
    : {
        drawn: accessoryNote(words, languageNote, heard).drawn,
        spoken: accessoryNote(namedWords, named, heard).spoken,
      };
  // 1.5.1 round 4: named as praying while it waits to go on (useGoingOn).
  const goingOnKey = useGoingOn((s) => s.key);
  const shown: PlayerState =
    goingOnKey !== null && goingOnKey === key && state === "paused" ? "playing" : state;
  const paused = shown === "paused";
  const openPrayer = () => {
    const path = originFor(key);
    if (!path || !key) return;
    // Round 7 (iOS final F5): at its player, where the screen reader is put (Screen).
    askToLandOnPlayer(key);
    // The prayer opens in the Prayers tab, with that tab's first page under it (Back).
    router.navigate(inTab(path, "(explore)") as never, { withAnchor: true });
  };
  const stop = () => {
    getPlayer().stop();
    // The bar goes with what it stopped, and it belongs to no page.
    pageInFront()?.focusHeading(250);
  };
  const pauseName = paused ? t("prayAlong.resumeShort") : t("prayAlong.pauseShort");
  const self = useRef<ViewRef>(null);
  // 1.5.1 round 2 (Pixel F2) and round 4 (R2-2 to R2-4): on Android only a screen reader's actions
  // reach the element's own (touch has the drawn parts): chosen from TalkBack's actions menu, whose
  // window goes after it. Pause and Stop: the prayer's word first, alone, then the reader back on
  // the bar, or on the page's heading (wordThenMove). Resume: the reader back on the bar, and the
  // prayer goes on once TalkBack has said it (goOnFromMenu): nothing is said over a prayer
  // (prayerQuiet; naming: the reader is not moved while a prayer is said aloud). VoiceOver keeps its
  // cursor on the bar after a rotor action, and Stop's move to the heading lands: iOS as it was.
  const fromMenu = Platform.OS === "android";
  const onAction = (e: AccessibilityActionEvent) => {
    const name = e.nativeEvent.actionName;
    // What is chosen while a prayer waits to go on is chosen instead (opening it is not).
    const waiting = goingOnNow();
    if (name !== "activate" && name !== "open") letGo();
    switch (name) {
      case "activate":
      case "open":
        openPrayer();
        break;
      case "toggle": {
        if (!fromMenu) {
          togglePrayAlong();
          break;
        }
        // Chosen again while it waits to go on (named Pause then): it stays paused.
        if (waiting) break;
        const now = usePlayer.getState();
        if (now.state === "paused" && now.key) {
          const named = `${nowPrayingLabel(t, title, "playing", spoken)} ${t("player.openPrayer")}`;
          goOnFromMenu(now.key, () => self.current, named);
          break;
        }
        togglePrayAlong();
        wordThenMove((ms) => focusScreenReaderOn(self, ms));
        break;
      }
      case "magicTap":
        togglePrayAlong();
        break;
      case "stop":
        if (!fromMenu) {
          stop();
          break;
        }
        getPlayer().stop();
        wordThenMove((ms) => pageInFront()?.focusHeading(ms) ?? (() => undefined));
        break;
    }
  };
  const icon = Math.round(22);
  return (
    <View
      ref={self}
      testID="now-praying"
      accessible
      accessibilityRole="button"
      accessibilityLabel={nowPrayingLabel(t, title, shown, spoken)}
      accessibilityHint={t("player.openPrayer")}
      accessibilityActions={[
        { name: "activate", label: t("player.openPrayer") },
        { name: "toggle", label: pauseName },
        { name: "stop", label: t("prayAlong.stopShort") },
        { name: "open", label: t("player.openPrayer") },
        { name: "magicTap" },
      ]}
      onAccessibilityAction={onAction}
      style={
        bar
          ? {
              minHeight: size.nowPlayingBar,
              marginHorizontal: space.tight + Math.max(insets.left, insets.right),
              marginTop: space.hair,
              marginBottom: space.tight,
              borderRadius: radius.card,
              borderWidth: 1,
              borderColor: colors.rule,
              backgroundColor: colors.paperBright,
              flexDirection: "row",
              alignItems: "center",
              paddingLeft: space.close,
              paddingRight: space.hair,
              gap: space.tight,
              // The card's lift, as the website's raised menus.
              shadowColor: "#000",
              shadowOpacity: 0.08,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 2 },
              elevation: 2,
            }
          : {
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: space.close,
              gap: space.tight,
            }
      }
    >
      {/* Sighted touch: the title opens the prayer; the icons pause and stop. The screen
          reader has the whole bar as one element with these as its actions. */}
      <View
        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space.tight }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Focusable
          {...nowPrayingPart("now-praying-open")}
          onPress={openPrayer}
          style={{
            flex: 1,
            minHeight: minTarget,
            flexDirection: "row",
            alignItems: "center",
            gap: space.tight + 2,
          }}
        >
          {!inline ? (
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.accentSoft,
              }}
            >
              <Icon name="megaphone" size={18} color={colors.accentEdge ?? colors.accent} />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text variant="meta" weight="medium" numberOfLines={1} maxFontSizeMultiplier={1.5}>
              {title}
            </Text>
            {!inline && (bar || !note) ? (
              <Text variant="label" tone="faint" numberOfLines={1} maxFontSizeMultiplier={1.5}>
                {nowPrayingState(t, state)}
              </Text>
            ) : null}
            {!inline && note ? (
              <Text
                testID="now-praying-note"
                variant="label"
                tone="faint"
                numberOfLines={bar ? 3 : 1}
                maxFontSizeMultiplier={1.5}
              >
                {note}
              </Text>
            ) : null}
          </View>
        </Focusable>
        <Focusable
          {...nowPrayingPart("now-praying-toggle")}
          onPress={() => togglePrayAlong()}
          style={({ pressed }) => ({
            width: minTarget,
            height: minTarget,
            borderRadius: minTarget / 2,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? colors.surfacePressed : "transparent",
          })}
        >
          <Icon name={paused ? "play" : "pause"} size={icon} color={colors.ink} />
        </Focusable>
        {!inline ? (
          <Focusable
            {...nowPrayingPart("now-praying-stop")}
            onPress={stop}
            style={({ pressed }) => ({
              width: minTarget,
              height: minTarget,
              borderRadius: minTarget / 2,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed ? colors.surfacePressed : "transparent",
            })}
          >
            <Icon name="stop" size={icon} color={colors.ink} />
          </Focusable>
        ) : null}
      </View>
    </View>
  );
}
