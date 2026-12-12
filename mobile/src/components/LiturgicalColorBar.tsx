import { View } from "react-native";

import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { liturgical, size, space, type LiturgicalColor } from "@/theme/tokens";
import { Text } from "./Text";

const KNOWN = new Set(Object.keys(liturgical));

export function normalizeLiturgicalColor(input: string | null | undefined): LiturgicalColor {
  const c = (input ?? "").trim().toLowerCase();
  if (c === "purple") return "violet";
  if (c === "pink") return "rose";
  return KNOWN.has(c) ? (c as LiturgicalColor) : "unknown";
}

/**
 * The day's liturgical colour: a thin bar and a swatch, with the colour's NAME always written
 * beside it (never colour alone). One stop: "Liturgical color: Green".
 */
export function LiturgicalColorBar({
  color,
  testID,
}: {
  color: string | null | undefined;
  testID?: string;
}) {
  const { colors } = useTheme();
  const t = useT();
  const key = normalizeLiturgicalColor(color);
  const name = t(`liturgical.${key}` as const);
  // "Liturgical color: Green", with the colour's name the heavier: the sentence is the
  // dictionary's, so its colon stands as the language sets it ("Couleur liturgique : Vert").
  const line = t("liturgical.spoken", { color: name });
  const lead = line.endsWith(name) ? line.slice(0, -name.length) : "";
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={line}
      style={{ gap: space.tight }}
    >
      <View style={{ height: 3, backgroundColor: liturgical[key], borderRadius: 1 }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
        <View
          style={{
            width: size.swatch,
            height: size.swatch,
            borderRadius: size.swatch / 2,
            backgroundColor: liturgical[key],
            borderWidth: 1,
            borderColor: colors.ruleControl,
          }}
        />
        <Text variant="meta" tone="faint">
          {lead}
          <Text variant="meta" weight="medium">
            {lead ? name : line}
          </Text>
        </Text>
      </View>
    </View>
  );
}
