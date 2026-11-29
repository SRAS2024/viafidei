import { View } from "react-native";

import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { radius, space, type } from "@/theme/tokens";

/**
 * Grey blocks in the shape of the page that is coming (title, lines, rows), so nothing jumps
 * when it arrives. One stop for the screen reader: "Loading prayers". Never animated.
 */
export function Skeleton({
  what,
  layout = "list",
  rows = 6,
  testID,
}: {
  what: string;
  layout?: "list" | "detail" | "cards";
  rows?: number;
  testID?: string;
}) {
  const { colors } = useTheme();
  const t = useT();
  const block = (w: number | `${number}%`, h: number, mt = 0) => (
    <View
      style={{
        width: w,
        height: h,
        marginTop: mt,
        backgroundColor: colors.skeleton,
        borderRadius: radius.small,
      }}
    />
  );
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("loading.what", { what })}
      aria-busy
      style={{ paddingHorizontal: space.gutter, paddingTop: space.close }}
    >
      {layout === "detail" ? (
        <>
          {block("80%", type.pageTitle.size)}
          {block("45%", type.meta.size, space.close)}
          {Array.from({ length: rows }, (_, i) => (
            <View key={i}>
              {block(
                i % 4 === 3 ? "60%" : "100%",
                type.body.size,
                i === 0 ? space.related : space.tight,
              )}
            </View>
          ))}
        </>
      ) : layout === "cards" ? (
        Array.from({ length: rows }, (_, i) => (
          <View
            key={i}
            style={{
              borderWidth: 1,
              borderColor: colors.rule,
              borderRadius: radius.control,
              padding: space.gutter,
              marginBottom: space.close,
            }}
          >
            {block("70%", type.cardTitle.size)}
            {block("40%", type.meta.size, space.tight)}
            {block("95%", type.note.size, space.tight)}
          </View>
        ))
      ) : (
        Array.from({ length: rows }, (_, i) => (
          <View
            key={i}
            style={{
              minHeight: 52,
              justifyContent: "center",
              borderBottomWidth: 1,
              borderBottomColor: colors.rule,
            }}
          >
            {block(i % 3 === 2 ? "55%" : "75%", type.note.size)}
          </View>
        ))
      )}
    </View>
  );
}
