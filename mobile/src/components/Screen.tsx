import { useFocusEffect } from "expo-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import { FlatList, ScrollView, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { focusScreenReaderOn, useReduceMotion, type ViewRef } from "@/a11y";
import { AnchorContext, type Anchors } from "./anchors";
import { layout, space } from "@/theme/tokens";
import { Header } from "./Header";
import { Paper } from "./Paper";
import { Text } from "./Text";

/**
 * The page's column: the whole width of a phone; on a wide screen (iPad, a tablet) the
 * website's 736 pt column (.vf-column), centred, with the paper still reaching the edges.
 */
export const COLUMN = { width: "100%", maxWidth: layout.column, alignSelf: "center" } as const;

/**
 * A long list drawn by the screen itself (virtualized: only the rows near the screen are
 * kept drawn), under the screen's title and whatever `children` put above it.
 */
export type ScreenList<T> = {
  data: readonly T[];
  renderItem: (item: T, index: number) => ReactElement | null;
  keyExtractor: (item: T, index: number) => string;
  /** Drawn after the last row (counts, Show more). */
  footer?: ReactNode;
  /** Space between rows (cards); rows between hairlines need none. */
  gap?: number;
};

/**
 * Every screen: the paper ground, the header, a large serif title that is the screen's
 * heading (the screen reader lands on it whenever the screen appears), then content.
 *
 * Hubs, lists and forms centre their title and lede, as the website's page openings do
 * (.vf-page-hero); a page to read (a prayer, a saint, the Agreement) sets them to the left,
 * as the website's detail pages (.vf-detail-header).
 *
 * 1.1 contract (DESIGN-1.1 §10.2; M0 accepts every prop with 1.0 behaviour, S3 builds them):
 * `header="modal"` is drawn as "stack"; `scroll="fill"` is the non-scrolling body at full
 * width with flex 1 and no title; `titleHidden` draws no title; `headingRef` is focused in
 * place of the title; `largeTitle` is the 1.0 title; `hero`, the content, `columns` (left,
 * then right) and `footer` are drawn one after another.
 */
export function Screen<T = unknown>({
  title,
  lede,
  header = "tab",
  align = "center",
  scroll = true,
  children,
  titleLang,
  titlePending = false,
  refreshControl,
  scrollTopKey,
  list,
  ledeTestID,
  testID,
  headingRef,
  titleHidden = false,
  columns,
  hero,
  footer,
}: {
  title: string;
  /** A test id for the lede (a sentence other code or tests look for). */
  ledeTestID?: string;
  /** When this changes (another page of a list), the screen scrolls back to its top. */
  scrollTopKey?: string | number;
  /**
   * The title is a stand-in ("Loading") until the page's own arrives; when it does, the
   * screen reader is moved to the heading again so the page is named.
   */
  titlePending?: boolean;
  lede?: string;
  /** "modal": the account screens (Close on the left, no search). */
  header?: "tab" | "stack" | "modal" | "none";
  /** "center" for hubs, lists and forms; "start" for a page to read. */
  align?: "center" | "start";
  /** "fill": no ScrollView; the body fills the screen at full width (the header stays). */
  scroll?: boolean | "fill";
  /** The focus target when the screen draws no title (required with scroll="fill"). */
  headingRef?: RefObject<ViewRef | null>;
  /** The title is not drawn (another element is the heading: give it as headingRef). */
  titleHidden?: boolean;
  /** The tab roots' large title. */
  largeTitle?: boolean;
  /** Two panes on a wide window (multiColumn), else one after the other. */
  columns?: { left: ReactNode; right: ReactNode };
  /** Drawn first, above the title (Profile's photo). */
  hero?: ReactNode;
  /** Full width, after the columns. */
  footer?: ReactNode;
  children?: ReactNode;
  titleLang?: string;
  refreshControl?: ScrollViewProps["refreshControl"];
  list?: ScreenList<T>;
  testID?: string;
}) {
  const titleRef = useRef<ViewRef>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const listRef = useRef<FlatList<T>>(null);
  const contentRef = useRef<ViewRef>(null);
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const focused = useRef(false);
  const focusTarget = headingRef ?? titleRef;
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      const cancel = focusScreenReaderOn(focusTarget, 450);
      return () => {
        focused.current = false;
        cancel();
      };
    }, [focusTarget]),
  );
  const lastTopKey = useRef(scrollTopKey);
  useEffect(() => {
    if (lastTopKey.current === scrollTopKey) return;
    lastTopKey.current = scrollTopKey;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [scrollTopKey]);
  const wasPending = useRef(titlePending);
  useEffect(() => {
    const named = wasPending.current && !titlePending;
    wasPending.current = titlePending;
    if (!named || !focused.current) return undefined;
    return focusScreenReaderOn(focusTarget, 250);
  }, [titlePending, focusTarget]);
  const anchors = useMemo<Anchors>(() => {
    const nodes = new Map<string, React.RefObject<ViewRef | null>>();
    return {
      register: (id, ref) => {
        nodes.set(id, ref);
        return () => {
          if (nodes.get(id) === ref) nodes.delete(id);
        };
      },
      jumpTo: (id) => {
        const ref = nodes.get(id);
        const node = ref?.current;
        const content = contentRef.current;
        if (!ref || !node) return false;
        try {
          if (content) {
            node.measureLayout(content, (_x, y) =>
              scrollRef.current?.scrollTo({
                y: Math.max(0, y - space.close),
                animated: !reduceMotion,
              }),
            );
          }
        } catch {
          // Measuring can fail while a layout is in flight; focus still moves.
        }
        focusScreenReaderOn(ref, 250);
        return true;
      },
    };
  }, [reduceMotion]);

  const centred = align === "center";
  // Centred lines are balanced, so a last line of one word does not look like a mistake
  // (Android balances; iOS pushes a lone word back to the line before).
  const balance = centred
    ? ({
        textAlign: "center",
        textBreakStrategy: "balanced",
        lineBreakStrategyIOS: "push-out",
      } as const)
    : null;
  const fill = scroll === "fill";
  const heading =
    titleHidden || fill ? null : (
      <View
        style={{
          paddingHorizontal: space.gutter,
          paddingTop: space.wide,
          paddingBottom: space.close,
          gap: space.tight,
        }}
      >
        <View
          ref={titleRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={title}
          testID="screen-title"
        >
          <Text
            variant="pageTitle"
            lang={titleLang}
            style={balance ? { textAlign: balance.textAlign } : undefined}
            textBreakStrategy={balance?.textBreakStrategy}
            lineBreakStrategyIOS={balance?.lineBreakStrategyIOS}
          >
            {title}
          </Text>
        </View>
        {lede ? (
          <Text
            variant="lede"
            tone="soft"
            testID={ledeTestID}
            style={balance ? { textAlign: balance.textAlign } : undefined}
            textBreakStrategy={balance?.textBreakStrategy}
            lineBreakStrategyIOS={balance?.lineBreakStrategyIOS}
          >
            {lede}
          </Text>
        ) : null}
      </View>
    );

  // Before M1 every part is drawn one after another, in reading order.
  const body = (
    <>
      {hero}
      {heading}
      {children}
      {columns ? (
        <>
          {columns.left}
          {columns.right}
        </>
      ) : null}
      {footer}
    </>
  );

  const gap = list?.gap ?? 0;
  const separator = useMemo(
    () => (gap ? () => <View style={{ height: gap }} /> : undefined),
    [gap],
  );

  const scrollProps = {
    contentContainerStyle: [{ paddingBottom: insets.bottom + space.section }, COLUMN],
    keyboardShouldPersistTaps: "handled" as const,
    keyboardDismissMode: "on-drag" as const,
    automaticallyAdjustKeyboardInsets: true,
    refreshControl,
  };

  return (
    <AnchorContext value={anchors}>
      <View style={{ flex: 1 }} testID={testID}>
        <Paper />
        {header !== "none" ? <Header mode={header === "modal" ? "stack" : header} /> : null}
        {list ? (
          <FlatList
            ref={listRef}
            {...scrollProps}
            data={list.data}
            keyExtractor={list.keyExtractor}
            renderItem={({ item, index }) => list.renderItem(item, index)}
            ListHeaderComponent={
              <View ref={contentRef} collapsable={false}>
                {hero}
                {heading}
                {children}
                {columns ? (
                  <>
                    {columns.left}
                    {columns.right}
                  </>
                ) : null}
              </View>
            }
            ListFooterComponent={
              list.footer || footer ? (
                <>
                  {list.footer}
                  {footer}
                </>
              ) : undefined
            }
            ItemSeparatorComponent={separator}
            // The first page (30 rows) is drawn whole, as before the list was virtualized, so
            // the screen reader finds every row of it; further pages are kept drawn many
            // screens ahead (no clipped subviews: those would hide rows from TalkBack).
            initialNumToRender={30}
            maxToRenderPerBatch={20}
            windowSize={21}
          />
        ) : fill ? (
          <View style={{ flex: 1 }}>{body}</View>
        ) : scroll ? (
          <ScrollView ref={scrollRef} {...scrollProps}>
            <View ref={contentRef} collapsable={false}>
              {body}
            </View>
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, COLUMN]}>{body}</View>
        )}
      </View>
    </AnchorContext>
  );
}
