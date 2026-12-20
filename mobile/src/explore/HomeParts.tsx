import { Children, type ReactNode, type RefObject } from "react";
import { Platform, View } from "react-native";

import {
  mainLanguage,
  spoken,
  spokenHeading,
  useReduceMotion,
  useVoiceFor,
  type ViewRef,
} from "@/a11y";
import { Focusable, pressedLook } from "@/components/Focusable";
import { Text } from "@/components/Text";
import { useCardFrame } from "@/components/Card";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { NUMERALS, type SectionNumber } from "./homeWords";

/**
 * The website home page's building blocks (src/app/_sections, globals.css "The homepage"),
 * drawn with the app's type and colours: section heads with their numerals, the cards'
 * parts, rows of links with hairlines and a quiet arrow, the secondary "… →" links.
 */

/** Above this text size every composition is one column (as the website's narrow screens). */
export const ONE_COLUMN_SCALE = 1.3;

/**
 * The website's container sizes for the home page (globals.css, `@container vf-home`), in
 * points of a section's content width (the page's width less its two gutters): section II's
 * parts go two across from 40rem (the readings across the row, split in two inside) and three
 * from 58rem; Begin here, the featured rail of six and the closing pair stand side by side from
 * 44rem (a rail of four, two across, from 40rem).
 */
export const HOME_CONTAINER = { two: 640, wide: 704, three: 928 } as const;

/**
 * Pure and tested: section II's columns in a section `width` points wide at `fontScale`
 * (enlarged text steps a composition down exactly as a narrow screen does).
 */
export function homeColumns(width: number, fontScale: number): 1 | 2 | 3 {
  if (width <= 0 || fontScale > ONE_COLUMN_SCALE) return 1;
  if (width >= HOME_CONTAINER.three) return 3;
  if (width >= HOME_CONTAINER.two) return 2;
  return 1;
}

/** Pure and tested: whether Begin here and the closing pair stand side by side (44rem). */
export function homeWide(width: number, fontScale: number): boolean {
  return width >= HOME_CONTAINER.wide && fontScale <= ONE_COLUMN_SCALE;
}

/**
 * Pure and tested: the featured rail's columns for `count` cards in a section `width` points
 * wide (FeaturedRail's .vf-grid--2 from 40rem, .vf-grid--3 from 44rem; one column below).
 */
export function railColumnsAt(cols: 2 | 3, width: number, fontScale: number): 1 | 2 | 3 {
  if (fontScale > ONE_COLUMN_SCALE) return 1;
  return width >= (cols === 3 ? HOME_CONTAINER.wide : HOME_CONTAINER.two) ? cols : 1;
}

/**
 * Pure and tested: whether section II's date is one line in a section `width` points wide
 * (globals.css .vf-home-date: the weekday takes its own line under 34rem, in the reader's
 * text size, so larger text steps down exactly as a narrow screen does).
 */
export function dateOnOneLine(width: number, fontScale: number): boolean {
  return width > 0 && width / fontScale >= 544;
}

/**
 * A section's head (HomeSectionHead.tsx): the numeral (I.–IV.) over the title, centred. One
 * heading for the screen reader: "1. Begin here" (a voice reads "I." as the pronoun, so the
 * digit is said, as on the website).
 */
export function SectionHead({
  n,
  title,
  lines,
  headingRef,
  testID,
}: {
  n: SectionNumber;
  title: string;
  /** Drawn instead of `title`, a line each (section II's date: the weekday, then the rest). */
  lines?: string[];
  /** The heading itself, for a page that moves the screen reader onto it. */
  headingRef?: RefObject<ViewRef | null>;
  testID?: string;
}) {
  return (
    <View
      ref={headingRef}
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${n}. ${spokenHeading(title, Platform.OS)}`}
      testID={testID}
      style={{ alignItems: "center", gap: 6, marginBottom: space.related }}
    >
      <Text variant="label" weight="medium" tone="faint" uppercase aria-hidden>
        {NUMERALS[n]}
      </Text>
      {(lines?.filter(Boolean).length ? lines.filter(Boolean) : [title]).map((line, i) => (
        <Text key={i} variant="section" style={{ textAlign: "center" }}>
          {line}
        </Text>
      ))}
    </View>
  );
}

/** The cards in rows of `columns` (each row's cards share its width and keep one height). */
export function Grid({
  columns,
  gap = 20,
  children,
  testID,
}: {
  columns: number;
  gap?: number;
  children: ReactNode;
  /** Names the grid, and each of its rows `<testID>-row-<n>`. */
  testID?: string;
}) {
  const items = Children.toArray(children).filter(Boolean);
  if (columns <= 1)
    return (
      <View style={{ gap }} testID={testID}>
        {items}
      </View>
    );
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <View style={{ gap }} testID={testID}>
      {rows.map((row, r) => (
        <View
          key={r}
          testID={testID ? `${testID}-row-${r}` : undefined}
          style={{ flexDirection: "row", gap, alignItems: "stretch" }}
        >
          {row.map((cell, c) => (
            <View key={c} style={{ flex: 1, minWidth: 0 }}>
              {cell}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** A card's ground (the website's .vf-card) with the home page's part padding. */
export function HomeCard({
  children,
  testID,
  padded = true,
  fill = true,
}: {
  children: ReactNode;
  testID?: string;
  padded?: boolean;
  fill?: boolean;
}) {
  const frame = useCardFrame();
  return (
    <View
      testID={testID}
      style={[
        frame,
        padded ? { paddingTop: 20, paddingHorizontal: 22, paddingBottom: 22 } : null,
        fill ? { flexGrow: 1 } : null,
      ]}
    >
      {children}
    </View>
  );
}

/** A card's heading (.vf-subhead): serif, a heading for the screen reader. */
export function Subhead({
  children,
  ruled = false,
  testID,
  headingRef,
}: {
  children: string;
  /** Section II's parts: a hairline under the heading. */
  ruled?: boolean;
  testID?: string;
  headingRef?: RefObject<ViewRef | null>;
}) {
  const { colors } = useTheme();
  return (
    <View
      ref={headingRef}
      accessible
      accessibilityRole="header"
      accessibilityLabel={spokenHeading(children, Platform.OS)}
      testID={testID}
      style={
        ruled
          ? {
              marginBottom: space.close,
              paddingBottom: 10,
              borderBottomWidth: 1,
              borderBottomColor: colors.rule,
            }
          : { marginBottom: space.tight }
      }
    >
      <Text variant="subsection">{children}</Text>
    </View>
  );
}

/** Rows of links with hairlines between them and a quiet arrow (.vf-link-rows). */
export function LinkRows({
  rows,
  compact = false,
  testID,
}: {
  rows: { key: string; label: string; onPress: () => void; lang?: string; testID?: string }[];
  /** The day's saints: smaller rows (.vf-link-rows--compact). */
  compact?: boolean;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  const voice = useVoiceFor();
  return (
    <View accessibilityRole="list" testID={testID}>
      {rows.map((row, i) => (
        <Focusable
          key={row.key}
          testID={row.testID}
          accessibilityRole="link"
          accessibilityLabel={row.label}
          accessibilityLanguage={voice(row.lang)}
          onPress={row.onPress}
          style={({ pressed }) => [
            {
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space.close,
              minHeight: Math.max(minTarget, compact ? 45 : 52),
              paddingVertical: compact ? 6 : space.tight,
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: colors.rule,
            },
            // Rows only dim when pressed (a whole-width row does not shrink).
            pressedLook(pressed, true),
          ]}
        >
          <Text variant={compact ? "factValue" : "rowTitle"} lang={row.lang} style={{ flex: 1 }}>
            {row.label}
          </Text>
          <Text variant="note" tone="faint" aria-hidden>
            →
          </Text>
        </Focusable>
      ))}
    </View>
  );
}

/** A secondary link standing alone ("Open the liturgical calendar →", .vf-link-action). */
export function LinkAction({
  label,
  onPress,
  testID,
  hidden = false,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
  /** Only drawn: the same page is already one stop for the screen reader (the card). */
  hidden?: boolean;
}) {
  const { minTarget } = useTheme();
  return (
    <Focusable
      testID={testID}
      accessible={!hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : undefined}
      accessibilityElementsHidden={hidden}
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: minTarget,
          justifyContent: "center",
          alignSelf: "flex-start",
          // One line stands in the middle of the 44 pt; two lines fill them, and keep their
          // room from what is above and below by this.
          paddingVertical: space.tight,
        },
        pressedLook(pressed, true),
      ]}
    >
      <Text variant="button" weight="medium" tone="link">
        {label} →
      </Text>
    </Focusable>
  );
}

/**
 * A content card (the website's ContentCard on the featured rail): the title, its kind, and
 * "Open →". One stop for the screen reader: a link named by its title and kind.
 */
export function EntryCard({
  title,
  meta,
  action,
  onPress,
  lang,
  testID,
}: {
  title: string;
  meta?: string | null;
  action: string;
  onPress: () => void;
  lang?: string;
  testID?: string;
}) {
  const frame = useCardFrame();
  const reduceMotion = useReduceMotion();
  const voice = useVoiceFor();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={spoken([title, meta].filter(Boolean).join(". "))}
      accessibilityLanguage={voice(mainLanguage([{ text: title, lang }, { text: meta }]))}
      onPress={onPress}
      style={({ pressed }) => [
        frame,
        { flexGrow: 1, paddingTop: 20, paddingHorizontal: 22, paddingBottom: 22 },
        pressedLook(pressed, reduceMotion),
      ]}
    >
      {/* The website never cuts a card's title (.vf-entry-title): a long prayer's name is whole. */}
      <Text variant="cardTitle" lang={lang}>
        {title}
      </Text>
      {meta ? (
        <Text variant="meta" tone="faint" style={{ marginTop: 6 }}>
          {meta}
        </Text>
      ) : null}
      <View style={{ flexGrow: 1 }} />
      <Text variant="button" weight="medium" tone="link" style={{ paddingTop: 14 }}>
        {action} →
      </Text>
    </Focusable>
  );
}

/** An entry card's shape while its prayer is read (unseen by the screen reader). */
export function EntryCardPlaceholder({ testID }: { testID?: string }) {
  const frame = useCardFrame();
  return (
    <View
      aria-hidden
      testID={testID}
      style={[frame, { flexGrow: 1, paddingTop: 20, paddingHorizontal: 22, paddingBottom: 22 }]}
    >
      <SkeletonLine width="85%" height={18} />
      <SkeletonLine width="55%" height={18} />
      <SkeletonLine width="30%" />
      <View style={{ flexGrow: 1 }} />
      <SkeletonLine width="20%" />
    </View>
  );
}

/** A placeholder line while the day loads (the shape of what is coming). */
export function SkeletonLine({
  width = "100%",
  height = 14,
}: {
  width?: `${number}%`;
  height?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      aria-hidden
      style={{
        width,
        height,
        marginVertical: 5,
        borderRadius: 2,
        backgroundColor: colors.skeleton,
      }}
    />
  );
}
