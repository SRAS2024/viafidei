import { useRef } from "react";
import { ActivityIndicator, useWindowDimensions, View } from "react-native";

import type { ViewRef } from "@/a11y";
import type { MilestoneFailure } from "@/api/milestones";
import { Button } from "@/components/Button";
import { Focusable } from "@/components/Focusable";
import { Icon } from "@/components/Icon";
import { Notice } from "@/components/Notice";
import { useScreenFocus } from "@/components/Screen";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { AGREEMENT_PATH } from "./agreement";
import type { MilestonePreset } from "./model";
import type { Attempts } from "./useMilestoneWrites";
import { failureKey } from "./words";

/**
 * The website's presets as centred rows, in the look of the ≡ menu's (MenuRows): one press
 * records the milestone. The row stays where it is and says so ("Baptism, already recorded"),
 * so whoever goes down the list never loses their place; why one could not be recorded stands
 * under its row.
 */
export function PresetRows({
  presets,
  recorded,
  going,
  failures,
  onRecord,
}: Attempts & {
  presets: readonly MilestonePreset[];
  /** The slugs that are recorded. */
  recorded: ReadonlySet<string>;
  onRecord: (preset: MilestonePreset, returnHere: () => void) => void;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="list">
      {presets.map((preset, i) => (
        <View key={preset.slug}>
          {i > 0 ? (
            <View
              style={{
                height: 1,
                marginHorizontal: space.gutter,
                backgroundColor: colors.rule,
                opacity: 0.7,
              }}
            />
          ) : null}
          <PresetRow
            preset={preset}
            recorded={recorded.has(preset.slug)}
            busy={going.has(preset.slug)}
            failure={failures[preset.slug]}
            onRecord={onRecord}
          />
        </View>
      ))}
    </View>
  );
}

function PresetRow({
  preset,
  recorded,
  busy,
  failure,
  onRecord,
}: {
  preset: MilestonePreset;
  recorded: boolean;
  busy: boolean;
  failure: MilestoneFailure | undefined;
  onRecord: (preset: MilestonePreset, returnHere: () => void) => void;
}) {
  const t = useT();
  const nav = useNav();
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const screen = useScreenFocus();
  const ref = useRef<ViewRef>(null);
  const returnHere = () => screen?.notePress(ref);
  const testID = `preset-${preset.slug}`;
  const name = t(preset.name);
  const already = t("site:profile.milestones.alreadyRecorded");
  const still = recorded || busy;
  const word = (
    <Text variant="cardTitle" style={{ textAlign: "center", flexShrink: busy ? 1 : undefined }}>
      {name}
    </Text>
  );
  return (
    <>
      <Focusable
        ref={ref}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityValue={recorded ? { text: already } : undefined}
        accessibilityHint={still ? undefined : t("milestones.record.hint")}
        accessibilityState={still ? { disabled: true, ...(busy ? { busy } : null) } : undefined}
        disabled={still ? true : undefined}
        onPress={() => onRecord(preset, returnHere)}
        style={({ pressed }) => ({
          alignItems: "center",
          justifyContent: "center",
          minHeight: Math.max(minTarget, 60),
          paddingVertical: space.close + 4,
          paddingHorizontal: space.gutter,
          backgroundColor: pressed ? colors.surfacePressed : "transparent",
          ...(busy ? { opacity: 0.55 } : null),
        })}
      >
        {busy ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <ActivityIndicator color={colors.link} testID={`${testID}-busy`} />
            </View>
            {word}
          </View>
        ) : (
          word
        )}
        {recorded ? (
          <View
            testID={`${testID}-recorded`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: space.hair + 2,
              marginTop: space.hair,
            }}
          >
            <Icon
              name="checkCircle"
              size={Math.round(18 * Math.min(fontScale, 2))}
              color={colors.link}
            />
            <Text variant="meta" weight="medium" tone="link" style={{ flexShrink: 1 }}>
              {already}
            </Text>
          </View>
        ) : null}
      </Focusable>
      {failure && !recorded ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.gutter }}>
          <Notice
            testID={`${testID}-failure`}
            tone="error"
            text={t(failureKey("record", failure))}
            action={
              failure === "agreement" ? (
                <Button
                  variant="secondary"
                  label={t("terms.title")}
                  testID={`${testID}-terms`}
                  onPress={() => {
                    // Accepted, this notice is gone: back to the row it stands under.
                    returnHere();
                    nav.push(AGREEMENT_PATH);
                  }}
                />
              ) : undefined
            }
          />
        </View>
      ) : null}
    </>
  );
}
