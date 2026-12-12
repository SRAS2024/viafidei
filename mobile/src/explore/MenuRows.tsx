import type { RefObject } from "react";
import { ActivityIndicator, View } from "react-native";

import type { ViewRef } from "@/a11y";
import { Focusable } from "@/components/Focusable";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/**
 * One row of a page of centred rows: in the ≡ menu a content type (its first page) or a section
 * (a type's page); since 1.4 also Profile's rows and those of Account management.
 */
export type MenuRow = {
  key: string;
  label: string;
  /**
   * Said after the word: on a type's page, the type a section is under ("Litanies, under
   * Prayers", as the website's groups say it, E7), so wherever the screen reader lands it
   * hears whose page it is.
   */
  value?: string;
  /** Said after the row where the press does more than its word says ("Shows its sections."). */
  hint?: string;
  /** The page the menu was opened from is here: the accent rule, spoken as selected. */
  selected?: boolean;
  /** "link" (default) opens a page; "button" does something where it stands (Log out). */
  role?: "link" | "button";
  /** What deletes: the word is drawn in the app's red (and says it: never colour alone). */
  tone?: "danger";
  /**
   * What the press started is under way: a spinner beside the word, the row dimmed, spoken as
   * busy, and pressed again it does nothing.
   */
  busy?: boolean;
  /** The row's test id where it is not `<testIDPrefix>-<key>`. */
  testID?: string;
  onPress: () => void;
};

/** Only what is true is spoken: a plain row has no state at all. */
function stateOf(row: MenuRow) {
  if (!row.selected && !row.busy) return undefined;
  return {
    ...(row.selected ? { selected: true } : null),
    ...(row.busy ? { busy: true, disabled: true } : null),
  };
}

/**
 * The ≡ menu's rows (1.3 M1, 1.3.1 M2), on its first page and on each content type's page
 * alike: every word centred in the parents' size, no heading drawn, set apart by very faint
 * lines the same inset on both sides. The row of the page the menu was opened from has a
 * short accent rule under its word and is spoken as selected (never colour alone). The rows
 * grow with the reader's text size (no line limit, so a long word wraps rather than being
 * cut) and stay centred in the page's column on a tablet.
 *
 * `landingKey` names the row the screen reader lands on when the page appears (the Screen's
 * `headingRef`, since no heading is drawn): it gets `landingRef`.
 *
 * 1.4: Profile and its Account management are the same rows under a heading of their own, where
 * the screen reader lands instead (there `landingRef` is only for a row the page itself must
 * find again: Delete account, which asks first). A row may be a button, may delete, and may be
 * busy; the rows of the ≡ menu are none of these.
 */
export function MenuRows({
  rows,
  landingKey,
  landingRef,
  testIDPrefix,
}: {
  rows: readonly MenuRow[];
  landingKey?: string;
  landingRef?: RefObject<ViewRef | null>;
  /** `menu` on the first page (menu-prayers), `menu-section` on a type's page. */
  testIDPrefix: string;
}) {
  const { colors, minTarget } = useTheme();
  return (
    <View accessibilityRole="list" style={{ paddingTop: space.tight, paddingBottom: space.wide }}>
      {rows.map((row, i) => {
        const testID = row.testID ?? `${testIDPrefix}-${row.key}`;
        const word = (
          <Text
            variant="cardTitle"
            tone={row.tone === "danger" ? "error" : "ink"}
            style={row.busy ? { textAlign: "center", flexShrink: 1 } : { textAlign: "center" }}
          >
            {row.label}
          </Text>
        );
        return (
          <View key={row.key}>
            {i > 0 ? (
              // Very faint lines between the rows, the same inset on both sides.
              <View
                style={{
                  height: 1,
                  marginHorizontal: space.gutter,
                  backgroundColor: colors.rule,
                  opacity: 0.7,
                }}
              />
            ) : null}
            <Focusable
              ref={row.key === landingKey ? landingRef : undefined}
              testID={testID}
              accessibilityRole={row.role ?? "link"}
              accessibilityLabel={row.label}
              accessibilityValue={row.value ? { text: row.value } : undefined}
              accessibilityHint={row.hint}
              accessibilityState={stateOf(row)}
              disabled={row.busy ? true : undefined}
              onPress={row.onPress}
              style={({ pressed }) => ({
                alignItems: "center",
                justifyContent: "center",
                minHeight: Math.max(minTarget, 60),
                paddingVertical: space.close + 4,
                paddingHorizontal: space.gutter,
                backgroundColor: pressed ? colors.surfacePressed : "transparent",
                ...(row.busy ? { opacity: 0.55 } : null),
              })}
            >
              {row.busy ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
                  <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    <ActivityIndicator color={colors.link} testID={`${testID}-busy`} />
                  </View>
                  {word}
                </View>
              ) : (
                word
              )}
              {row.selected ? (
                // The page the menu was opened from: a short accent rule under its centred word.
                <View
                  testID={`${testID}-mark`}
                  style={{
                    width: 28,
                    height: 2,
                    marginTop: space.hair + 2,
                    borderRadius: 1,
                    backgroundColor: colors.accent,
                  }}
                />
              ) : null}
            </Focusable>
          </View>
        );
      })}
    </View>
  );
}
