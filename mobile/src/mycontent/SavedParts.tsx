import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import { useWindowDimensions, View } from "react-native";

import { useAnnounced, useReduceMotion, type ViewRef } from "@/a11y";
import { Focusable, Icon, pressedLook, Screen, Text, useCardFrame } from "@/components";
import { probeHours, remindersInUse, useHours } from "@/hours/availability";
import { useToday } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { useReminders } from "@/store/reminders";
import { useTheme } from "@/theme";
import { site, space } from "@/theme/tokens";
import { prayingList, type PrayingItem } from "./praying";
import { cardPlace, RemovablePart } from "./removal";

/**
 * The prayers the member prays (the reminders they keep, the Hours they chose once the website
 * serves them, the day's readings), in the order of the day: Prayers & Devotions' prayed cards.
 */
export function usePrayingList(): PrayingItem[] {
  const hoursServed = useHours((s) => s.available);
  const stored = useReminders((s) => s.items);
  const readings = useReminders((s) => s.readings);
  const today = useToday();
  // The Hours appear once the website serves their texts.
  useEffect(() => {
    void probeHours();
  }, []);
  return useMemo(
    () => prayingList(remindersInUse(stored, hoursServed), readings, today),
    [stored, hoursServed, readings, today],
  );
}

/**
 * A page whose cards the member can remove (the Saved pages, Favorites, Downloads): the cards
 * one under another, as many as were saved (the screen keeps only those near the window drawn),
 * or, with none, the page's words. A removed card hands the screen reader to its neighbour, the
 * last one to the words.
 */
export function SavedPage<T>({
  title,
  lede,
  ledeTestID,
  testID,
  items,
  idOf,
  card,
  empty,
  above,
  below,
  landOn,
}: {
  title: string;
  lede?: string;
  ledeTestID?: string;
  testID: string;
  items: readonly T[];
  idOf: (item: T) => string;
  card: (item: T) => ReactElement;
  empty: { text: string; testID: string; action?: ReactNode };
  /** Over the cards (what Prayers & Devotions says of its reminders, Favorites' filter). */
  above?: ReactNode;
  /** Under the last card. */
  below?: ReactNode;
  /**
   * 1.5 round 5 (lane bell): the card (by its id) the screen reader is put on as the page opens,
   * in the heading's place (a bell row of a moment of prayer, src/inbox/open.ts `cardHref`), and
   * again at each new ask (`asked`) while the page stays open.
   */
  landOn?: { id: string; asked?: string };
}) {
  const words = useRef<ViewRef>(null);
  const ids = useMemo(() => items.map(idOf), [items, idOf]);
  const [cards] = useState(() => new Map<string, RefObject<ViewRef | null>>());
  const landId = landOn?.id;
  const landAsked = landOn?.asked;
  const landing = useMemo(
    () => (landId ? cardPlace(cards, landId, landAsked) : undefined),
    [cards, landId, landAsked],
  );
  const side = { paddingHorizontal: space.gutter };
  return (
    <RemovablePart ids={ids} heading={words} cards={cards}>
      <Screen
        header="stack"
        title={title}
        landOn={landing}
        landIndex={landId ? ids.indexOf(landId) : undefined}
        lede={lede}
        ledeTestID={ledeTestID}
        testID={testID}
        list={{
          data: items,
          keyExtractor: idOf,
          gap: space.close,
          renderItem: (item) => <View style={side}>{card(item)}</View>,
          footer: (
            <View style={[side, { paddingBottom: space.section }]}>
              {below && items.length ? (
                <View style={{ paddingTop: space.close }}>{below}</View>
              ) : null}
            </View>
          ),
        }}
      >
        <View style={[side, { paddingTop: space.related }]}>
          {above}
          {items.length ? null : <CenteredEmpty {...empty} focusRef={words} />}
        </View>
      </Screen>
    </RemovablePart>
  );
}

/**
 * One of the Saved tab's five cards (1.3, T1): the page's name at the left in the card serif, a
 * quiet count and the arrow at the right; the whole card is one link stop, named by the page,
 * its count as the value ("Saints, 3") and what the page holds as the hint.
 */
export function SavedNavCard({
  title,
  count,
  hint,
  href,
  testID,
}: {
  title: string;
  /**
   * How many the page holds; left out while the phone does not know (Journals, before their
   * list has come from the server: savedJournalsCount).
   */
  count?: number;
  hint: string;
  href: string;
  testID: string;
}) {
  const nav = useNav();
  const frame = useCardFrame();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const { fontScale } = useWindowDimensions();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={title}
      accessibilityValue={count === undefined ? undefined : { text: String(count) }}
      accessibilityHint={hint}
      onPress={() => nav.push(href)}
      style={({ pressed }) => [
        frame,
        {
          paddingVertical: site.cardPadY,
          paddingHorizontal: site.cardPadX,
          flexDirection: "row",
          alignItems: "center",
          gap: space.close,
        },
        pressed && { borderColor: colors.ruleControl, backgroundColor: colors.surfacePressed },
        pressedLook(pressed, reduceMotion),
      ]}
    >
      <Text variant="cardTitle" style={{ flex: 1 }}>
        {title}
      </Text>
      {count === undefined ? null : (
        <Text variant="meta" tone="faint" testID={`${testID}-count`}>
          {String(count)}
        </Text>
      )}
      <Icon
        name="chevronRight"
        size={Math.round(18 * Math.min(fontScale, 2))}
        color={colors.inkFaint}
      />
    </Focusable>
  );
}

/**
 * A Saved page with nothing in it: its words in the middle of the page, faded, under the website's
 * short rule (EmptyState's look: the owner's "No Saints"), with what may be done under them
 * (Prayers & Devotions' Add a prayer). `focusRef` is the words' one stop: after the last card
 * of the page is removed, the screen reader lands there (removal.tsx). `live`: as EmptyState's.
 */
export function CenteredEmpty({
  text,
  live = false,
  action,
  focusRef,
  testID,
}: {
  text: string;
  live?: boolean;
  action?: ReactNode;
  focusRef?: RefObject<ViewRef | null>;
  testID?: string;
}) {
  const { height } = useWindowDimensions();
  const { colors } = useTheme();
  useAnnounced(live ? text : null);
  return (
    <View
      testID={testID}
      style={{
        minHeight: Math.round(height * 0.45),
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: space.wide,
        paddingBottom: space.wide,
        gap: space.close,
      }}
    >
      <View
        aria-hidden
        style={{ width: 56, height: 1, backgroundColor: colors.ink, opacity: 0.4 }}
      />
      <View
        ref={focusRef}
        accessible
        accessibilityLabel={text}
        testID={testID ? `${testID}-words` : undefined}
      >
        <Text
          variant="note"
          tone="soft"
          style={{ textAlign: "center" }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
        >
          {text}
        </Text>
      </View>
      {action ? (
        <View style={{ alignSelf: "stretch", paddingTop: space.tight }}>{action}</View>
      ) : null}
    </View>
  );
}
