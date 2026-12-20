import { useEffect, useRef, useState, type RefObject } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import {
  focusAfterSheet,
  focusModalHeading,
  loadingA11y,
  stopReadingOnBack,
  useReduceMotion,
  type ViewRef,
} from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { BodySection, ItemBody, ItemDetail } from "@/api/types";
import { Focusable, Icon, SectionBody, Text } from "@/components";
import { useT } from "@/i18n";
import { pageLang, partLang } from "@/i18n/content";
import { useOfflineNow } from "@/offline/network";
import { useTheme } from "@/theme";
import { liturgical, siteRadius, space } from "@/theme/tokens";
import { ITEM_SLUG, receivedName, type Received } from "./received";

/** The sacrament page's part the card shows: "What the Church teaches". */
export const TEACHING = "theologicalOverview";
/** The card's width at most (the website's small dialog). */
const CARD_MAX = 340;
/** The X: its line and its target. */
const CLOSE_ICON = 18;
/** Each sacrament's page, as the page itself asks for it (so the copy it kept is the card's). */
export const sacramentPath = (r: Pick<Received, "key">): string =>
  `/items/sacrament/${ITEM_SLUG[r.key]}`;
export const SACRAMENT_PAGE_OPTIONS = { keep: true } as const;

/** Pure and tested: the page's teaching, else its first part (null: the page has none). */
export function teachingOf(body: ItemBody | undefined): BodySection | null {
  const sections = body?.sections ?? [];
  return sections.find((s) => s.id === TEACHING) ?? sections[0] ?? null;
}

/**
 * A received sacrament's description in Saved › Sacraments (1.5): a small card with a gold rim
 * over the dimmed page, a small X at its top left, and only the sacrament page's "What the Church
 * teaches", in the language it is written in, with the machine-translation note when it is one.
 * It comes from the copy this phone keeps of the page, else from the website.
 *
 * It closes with the X, a tap outside it, Escape, Android's Back and the screen reader's escape
 * (two-finger Z). Its heading is the sacrament's name (not drawn: the medallion under it says
 * it); the X comes before the heading in the swipe order, then the description (r4 sac: iOS
 * orders by place, and React Native 0.88 has no working order of its own, so Android has it so
 * too). VoiceOver starts on the heading. TalkBack says the name first, as the window's title (its
 * first text, drawn unseen), then starts by itself on the first thing that does not say that
 * title, the X (r4 sac, rounds 2 and 3); moving it to the heading after that cut "Close" off at
 * faster speech. Nothing behind the card is reachable. Closed, the screen reader
 * goes back to the medallion that opened it (TalkBack by itself, once the window has gone). A key
 * does not stop TalkBack's speech as a touch does, so Back and Escape first tell TalkBack the X
 * has the focus: it says "Close", which stops what it was reading in the card
 * (stopReadingOnBack). It fades out as it faded in; with Reduce Motion it appears and goes without
 * fading.
 */
export function SacramentCard({
  received,
  onClose,
  opener,
}: {
  /** Null: closed. */
  received: Received | null;
  onClose: () => void;
  opener: RefObject<ViewRef | null>;
}) {
  const reduceMotion = useReduceMotion();
  const open = received !== null;
  // The card stays in its window while the window fades out. iOS keeps a closing window, and
  // draws what it is given, until its fade has ended (onDismiss): emptied at once, the card and
  // its dimming vanished and an empty window faded. Android closes the window itself.
  const [kept, setKept] = useState<Received | null>(received);
  if (received !== null && received !== kept) setKept(received);
  // Each opening is a card of its own, and the screen reader starts on its heading: opened again
  // before the last one's window had gone (iOS), it would else still be that card.
  const [opening, setOpening] = useState({ open, count: 0 });
  if (opening.open !== open) setOpening({ open, count: opening.count + (open ? 1 : 0) });
  const wasOpen = useRef(open);
  const goingBack = useRef<(() => void) | null>(null);
  const headingRef = useRef<ViewRef>(null);
  const closeRef = useRef<ViewRef>(null);
  useEffect(() => {
    if (wasOpen.current && !open) {
      // Android (r4 sac, Pixel F1): TalkBack goes back to the medallion by itself, once the
      // window has gone, and says it whole ("Via Fidei", then the medallion), with the X, a tap
      // outside and Back alike; moved there besides, it was named twice or said shorter.
      goingBack.current = focusAfterSheet(opener);
    }
    // Opened again before the screen reader was put back on the medallion: it stays in the card.
    if (!wasOpen.current && open) {
      goingBack.current?.();
      goingBack.current = null;
    }
    wasOpen.current = open;
  }, [open, opener]);
  return (
    <Modal
      visible={open}
      transparent
      animationType={reduceMotion ? "none" : "fade"}
      // Android's Back or Escape key, or TalkBack's Back gesture: TalkBack stops what it was
      // reading in the card first ("Close"); a key alone did not stop it (r4 sac, round 2).
      onRequestClose={() => {
        stopReadingOnBack(closeRef);
        onClose();
      }}
      // Asked for as the fade ends: a card opened again meanwhile stays.
      onDismiss={open ? undefined : () => setKept(null)}
      statusBarTranslucent
      testID="sacrament-card-window"
    >
      {kept ? (
        <Card
          key={opening.count}
          received={kept}
          onClose={onClose}
          headingRef={headingRef}
          closeRef={closeRef}
        />
      ) : null}
    </Modal>
  );
}

function Card({
  received,
  onClose,
  headingRef,
  closeRef,
}: {
  received: Received;
  onClose: () => void;
  headingRef: RefObject<ViewRef | null>;
  closeRef: RefObject<ViewRef | null>;
}) {
  const t = useT();
  const offline = useOfflineNow();
  const { colors, minTarget } = useTheme();
  const name = receivedName(received, t);
  const page = useApiResource<ItemDetail>(sacramentPath(received), SACRAMENT_PAGE_OPTIONS);
  const d = page.data;
  const teaching = teachingOf(d?.body as ItemBody | undefined);
  // In the language it is written in: the website names it (1.5), for the page may say it is in
  // the reader's language while this part is still English; else the page's.
  const lang = partLang(t.locale, teaching?.lang, pageLang(t.locale, d));
  // The note is for a text the reader is given in their language by a machine, not for one that
  // is still in its own.
  const machine = Boolean(d?.language?.machineTranslated) && lang === undefined;
  // iOS: VoiceOver is put on the heading once the card is drawn (Android: nothing; see above).
  useEffect(() => focusModalHeading(headingRef), [headingRef]);

  const body = teaching ? (
    <>
      <SectionBody section={teaching} lang={lang} />
      {machine ? (
        <Text variant="meta" tone="faint" testID="sacrament-card-machine">
          {t("item.machineTranslated")}
        </Text>
      ) : null}
    </>
  ) : page.status === "loading" ? (
    <View
      {...loadingA11y(t("site:common.loading"))}
      style={{ paddingVertical: space.wide }}
      testID="sacrament-card-loading"
    >
      <ActivityIndicator color={colors.link} />
    </View>
  ) : (
    <Text variant="body" tone="soft" testID="sacrament-card-missing">
      {page.error?.code !== "offline"
        ? t("error.generic")
        : // Round 4: online, no answer came because Via Fidei is not answering.
          t(offline ? "saved.sacramentOffline" : "noAnswer.tryAgain")}
    </Text>
  );

  return (
    <View style={styles.centre}>
      {/* A tap outside the card closes it; the screen reader has Close and its escape. */}
      <Pressable
        testID="sacrament-card-outside"
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
        onPress={onClose}
        accessible={false}
        importantForAccessibility="no"
        focusable={false}
      />
      <View
        testID="sacrament-card"
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
        style={{
          width: "100%",
          maxWidth: CARD_MAX,
          maxHeight: "70%",
          backgroundColor: colors.paperBright,
          borderColor: liturgical.gold,
          borderWidth: 1.5,
          borderRadius: siteRadius.large,
          overflow: "hidden",
        }}
      >
        {/* The small X at the top left: first in the swipe order (as iOS orders by place), and
            where TalkBack starts, after the name. */}
        <Focusable
          ref={closeRef}
          testID="sacrament-card-close"
          accessibilityRole="button"
          accessibilityLabel={t("nav.close")}
          onPress={onClose}
          style={({ pressed }) => ({
            position: "absolute",
            top: 0,
            left: 0,
            width: minTarget,
            height: minTarget,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: siteRadius.control,
            backgroundColor: pressed ? colors.surfacePressed : "transparent",
          })}
        >
          <Icon name="close" size={CLOSE_ICON} color={colors.ink} />
        </Focusable>
        {/* The name, the card's heading, in the X's row: where VoiceOver starts. */}
        <View
          ref={headingRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={name}
          testID="sacrament-card-heading"
          style={{
            height: minTarget,
            marginLeft: minTarget,
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {/* The name again, no stop of its own and never seen (opacity 0): the window's first
              text, which TalkBack says as the window's title (it was the description, read whole
              first). Heard so on the Pixel. (A "transparent" text colour Android draws black.) */}
          <Text
            variant="meta"
            numberOfLines={1}
            accessible={false}
            importantForAccessibility="no"
            accessibilityElementsHidden
            style={{ opacity: 0 }}
            testID="sacrament-card-title"
          >
            {name}
          </Text>
        </View>
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space.gutter,
            paddingBottom: space.gutter,
            gap: space.close,
          }}
        >
          {body}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.gutter,
  },
});
