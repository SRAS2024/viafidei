import { useFocusEffect } from "expo-router";
import { useCallback, useRef, type ReactNode } from "react";
import { ScrollView, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { focusScreenReaderOn, type ViewRef } from "@/a11y";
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
  refreshControl,
  testID,
}: {
  title: string;
  lede?: string;
  header?: "tab" | "stack" | "none";
  scroll?: boolean;
  children?: ReactNode;
  titleLang?: string;
  refreshControl?: ScrollViewProps["refreshControl"];
  testID?: string;
}) {
  const titleRef = useRef<ViewRef>(null);
  const insets = useSafeAreaInsets();
  useFocusEffect(useCallback(() => focusScreenReaderOn(titleRef, 450), []));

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
    <View style={{ flex: 1 }} testID={testID}>
      <Paper />
      {header !== "none" ? <Header mode={header} /> : null}
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + space.section }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          refreshControl={refreshControl}
        >
          {heading}
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          {heading}
          {children}
        </View>
      )}
    </View>
  );
}
