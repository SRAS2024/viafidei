import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, type ComponentRef, type ReactNode } from "react";
import { ScrollView, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { focusScreenReaderOn, useReduceMotion, type ViewRef } from "@/a11y";
import { AnchorContext, type Anchors } from "./anchors";
import { space } from "@/theme/tokens";
import { Header } from "./Header";
import { Paper } from "./Paper";
import { Text } from "./Text";

/**
 * Every screen: the paper ground, the header, a large serif title that is the screen's
 * heading (the screen reader lands on it whenever the screen appears), then content.
 */
export function Screen({
  title,
  lede,
  header = "tab",
  scroll = true,
  children,
  titleLang,
  titlePending = false,
  refreshControl,
  scrollTopKey,
  testID,
}: {
  title: string;
  /** When this changes (another page of a list), the screen scrolls back to its top. */
  scrollTopKey?: string | number;
  /**
   * The title is a stand-in ("Loading") until the page's own arrives; when it does, the
   * screen reader is moved to the heading again so the page is named.
   */
  titlePending?: boolean;
  lede?: string;
  header?: "tab" | "stack" | "none";
  scroll?: boolean;
  children?: ReactNode;
  titleLang?: string;
  refreshControl?: ScrollViewProps["refreshControl"];
  testID?: string;
}) {
  const titleRef = useRef<ViewRef>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<ViewRef>(null);
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      const cancel = focusScreenReaderOn(titleRef, 450);
      return () => {
        focused.current = false;
        cancel();
      };
    }, []),
  );
  const lastTopKey = useRef(scrollTopKey);
  useEffect(() => {
    if (lastTopKey.current === scrollTopKey) return;
    lastTopKey.current = scrollTopKey;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [scrollTopKey]);
  const wasPending = useRef(titlePending);
  useEffect(() => {
    const named = wasPending.current && !titlePending;
    wasPending.current = titlePending;
    if (!named || !focused.current) return undefined;
    return focusScreenReaderOn(titleRef, 250);
  }, [titlePending]);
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

  const heading = (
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
        <Text variant="pageTitle" lang={titleLang}>
          {title}
        </Text>
      </View>
      {lede ? (
        <Text variant="lede" tone="soft">
          {lede}
        </Text>
      ) : null}
    </View>
  );

  return (
    <AnchorContext value={anchors}>
      <View style={{ flex: 1 }} testID={testID}>
        <Paper />
        {header !== "none" ? <Header mode={header} /> : null}
        {scroll ? (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={{ paddingBottom: insets.bottom + space.section }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            refreshControl={refreshControl}
          >
            <View ref={contentRef} collapsable={false}>
              {heading}
              {children}
            </View>
          </ScrollView>
        ) : (
          <View style={{ flex: 1 }}>
            {heading}
            {children}
          </View>
        )}
      </View>
    </AnchorContext>
  );
}
