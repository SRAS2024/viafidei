import { useWindowDimensions, View } from "react-native";

import { loadingA11y } from "@/a11y";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { radius, siteRadius, size, space, type, type TypeRole } from "@/theme/tokens";
import { MAX_SCALE } from "./Text";

/** Pure and tested: the height one line of a type role takes at a text size, as Text draws it. */
export function lineHeightFor(role: TypeRole, fontScale = 1): number {
  const spec = type[role];
  const scale = Math.min(fontScale, MAX_SCALE[role] ?? Infinity);
  return Math.round(spec.size * scale * spec.line);
}

/**
 * Grey bars in the shape of the page that is coming, so nothing jumps when it arrives: each
 * bar sits in a box the height of the real line it stands for (the website's 0.62 em bars in
 * real line boxes), and the boxes grow with the text size as the text will. One stop for the
 * screen reader: "Loading prayers", or "Loading" where the name of what is coming is not known
 * yet. Never animated.
 */
export function Skeleton({
  what,
  layout = "list",
  rows = 6,
  testID,
}: {
  what?: string;
  layout?: "list" | "detail" | "cards" | "prayer";
  rows?: number;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const t = useT();
  const line = (w: number | `${number}%`, role: TypeRole, key?: string | number) => {
    const h = lineHeightFor(role, fontScale);
    const bar = Math.max(
      6,
      Math.round(type[role].size * Math.min(fontScale, MAX_SCALE[role] ?? Infinity) * 0.62),
    );
    return (
      <View key={key} style={{ height: h, justifyContent: "center" }}>
        <View
          style={{
            width: w,
            height: bar,
            backgroundColor: colors.skeleton,
            borderRadius: radius.small,
          }}
        />
      </View>
    );
  };
  return (
    <View
      testID={testID}
      {...loadingA11y(what ? t("loading.what", { what }) : t("site:common.loading"))}
    >
      {layout === "prayer" ? (
        // A prayer's page: the language choices, then the prayer's lines.
        <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
          <View style={{ flexDirection: "row", gap: space.tight }}>
            {[78, 62, 70].map((w, i) => (
              <View
                key={i}
                style={{
                  width: w,
                  height: lineHeightFor("chip", fontScale) + 2 * space.close,
                  minHeight: minTarget,
                  borderRadius: siteRadius.control,
                  borderWidth: 1,
                  borderColor: colors.skeleton,
                }}
              />
            ))}
          </View>
          <View>
            {Array.from({ length: rows }, (_, i) =>
              line(i % 3 === 2 ? "58%" : i % 3 === 1 ? "84%" : "72%", "prayer", i),
            )}
          </View>
        </View>
      ) : layout === "detail" ? (
        <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
          {line("38%", "label")}
          <View>
            {line("100%", "lede", "l1")}
            {line("72%", "lede", "l2")}
          </View>
          <View
            style={{
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderColor: colors.rule,
              paddingVertical: space.close,
              gap: space.tight,
            }}
          >
            {line("24%", "fieldLabel", "f1")}
            {line("46%", "factValue", "f2")}
          </View>
          <View style={{ paddingTop: space.tight }}>
            {Array.from({ length: rows }, (_, i) => line(i % 4 === 3 ? "62%" : "100%", "body", i))}
          </View>
        </View>
      ) : layout === "cards" ? (
        <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
          {Array.from({ length: rows }, (_, i) => (
            <View
              key={i}
              style={{
                borderWidth: 1,
                borderColor: colors.rule,
                borderRadius: siteRadius.control,
                backgroundColor: colors.surfaceCard,
                padding: space.card,
                gap: space.hair,
              }}
            >
              {line(i % 2 ? "58%" : "72%", "cardTitle")}
              {line("40%", "meta")}
              <View style={{ marginTop: space.tight }}>
                {line("96%", "note", "e1")}
                {line("64%", "note", "e2")}
              </View>
            </View>
          ))}
        </View>
      ) : (
        Array.from({ length: rows }, (_, i) => (
          <View
            key={i}
            style={{
              minHeight: size.linkRow,
              justifyContent: "center",
              paddingHorizontal: space.gutter,
              paddingVertical: space.close,
              gap: 2,
              borderBottomWidth: 1,
              borderBottomColor: colors.rule,
            }}
          >
            {line(i % 3 === 2 ? "52%" : "70%", "rowTitle")}
            {line(i % 3 === 1 ? "58%" : "44%", "meta")}
          </View>
        ))
      )}
    </View>
  );
}
