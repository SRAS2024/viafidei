import { useRef } from "react";
import { ActivityIndicator, useWindowDimensions, View } from "react-native";

import type { ViewRef } from "@/a11y";
import { FailureNotice, Focusable, Icon, Text } from "@/components";
import { useT } from "@/i18n";
import { useOfflineNow } from "@/offline/network";
import { useMilestones } from "@/store/milestones";
import { useNotKept } from "@/store/phone";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { whyNow, type Waits } from "@/waiting/model";
import { toldReason } from "@/waiting/words";
import type { MilestonePreset } from "./model";
import type { Recording } from "./useMilestoneWrites";
import { whyNotThere } from "./words";

/** How a preset stands that is recorded: in the account, or (`waits`) on this phone so far. */
export type Recorded = { waits?: Waits };

/**
 * The website's presets as centred rows, in the look of the ≡ menu's (MenuRows): one press
 * records the milestone. The row stays where it is and says so ("Baptism, already recorded", or
 * that it is not in the account yet), so whoever goes down the list never loses their place; why
 * one could not be recorded stands under its row.
 */
export function PresetRows({
  presets,
  recorded,
  held,
  recording,
}: {
  presets: readonly MilestonePreset[];
  /** Those that are recorded, by their slugs. */
  recorded: ReadonlyMap<string, Recorded>;
  /** The Terms & Conditions are waiting to be accepted. */
  held: boolean;
  recording: Recording;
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
            recorded={recorded.get(preset.slug)}
            held={held}
            busy={recording.going.has(preset.slug)}
            recording={recording}
          />
        </View>
      ))}
    </View>
  );
}

function PresetRow({
  preset,
  recorded,
  held,
  busy,
  recording,
}: {
  preset: MilestonePreset;
  recorded: Recorded | undefined;
  held: boolean;
  busy: boolean;
  recording: Recording;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const ref = useRef<ViewRef>(null);
  const testID = `preset-${preset.slug}`;
  const name = t(preset.name);
  const waits = recorded?.waits;
  const unkept = useNotKept(useMilestones);
  // Its words follow the network, drawn (round 4, round 2: src/waiting/words.ts asNetworkIs).
  const offline = useOfflineNow();
  const why = waits ? whyNow(waits.why, held) : null;
  const state = recorded
    ? t(waits ? "waits.new" : "site:profile.milestones.alreadyRecorded")
    : null;
  const still = recorded !== undefined || busy;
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
        accessibilityValue={state ? { text: state } : undefined}
        accessibilityHint={still ? undefined : t("milestones.record.hint")}
        accessibilityState={still ? { disabled: true, ...(busy ? { busy } : null) } : undefined}
        disabled={still ? true : undefined}
        onPress={() => recording.record(preset, ref)}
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
        {state ? (
          <View
            testID={`${testID}-${waits ? "waits" : "recorded"}`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: space.hair + 2,
              marginTop: space.hair,
            }}
          >
            <Icon
              name={waits ? "clock" : "checkCircle"}
              size={Math.round(18 * Math.min(fontScale, 2))}
              color={waits ? colors.inkSoft : colors.link}
            />
            <Text
              variant="meta"
              weight="medium"
              tone={waits ? "soft" : "link"}
              style={{ flexShrink: 1 }}
            >
              {state}
            </Text>
          </View>
        ) : null}
      </Focusable>
      {why ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.gutter }}>
          <FailureNotice
            testID={testID}
            failure={why}
            text={t(whyNotThere(preset.tier, toldReason(why, unkept), offline))}
            busy={busy}
            again={() => recording.again(preset, ref)}
          />
        </View>
      ) : null}
    </>
  );
}
