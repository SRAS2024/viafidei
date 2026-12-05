import { useState } from "react";
import { View } from "react-native";

import { Labelled, ListRow, SegmentedControl, Sheet, Text } from "@/components";
import { LOCALE_LABELS, SPEECH_LANGUAGE, SUPPORTED_LOCALES, useT } from "@/i18n";
import {
  PRAYER_LANGUAGES,
  useSettings,
  type Appearance,
  type PrayerLanguage,
  type Rate,
  type Voice,
} from "@/store/settings";
import { space } from "@/theme/tokens";
import { Group, GroupItem, GroupRow } from "./Group";

/**
 * Profile → Settings (DESIGN-1.1 §5.1-4): the look, the language, the prayer language, and
 * the voice and speed of Pray along. Kept on this device, and with the account when signed
 * in (src/sync/account.ts). The Church stays on the Calendar tab. The choices' own feedback
 * (selection haptics) belongs to the shared controls (S3's SegmentedControl and ListRow).
 */
export function SettingsGroup() {
  const t = useT();
  const s = useSettings();
  const [sheet, setSheet] = useState<"language" | "prayer" | null>(null);
  const prayerName = (l: PrayerLanguage | null) =>
    l ? t(`site:prayerLanguage.${l}`) : t("profile.prayerLanguageAuto");

  return (
    <>
      <Group title={t("site:nav.settings")} testID="group-settings">
        <GroupItem>
          <Labelled label={t("site:profile.settings.section.appearance")}>
            <SegmentedControl<Appearance>
              testID="appearance"
              label={t("site:profile.settings.section.appearance")}
              value={s.appearance}
              onChange={s.setAppearance}
              options={[
                { key: "light", label: t("appearance.light") },
                { key: "dark", label: t("appearance.dark") },
                { key: "system", label: t("appearance.system") },
              ]}
            />
          </Labelled>
        </GroupItem>
        <GroupRow
          testID="language-row"
          title={t("site:profile.settings.section.language")}
          value={s.locale ? LOCALE_LABELS[s.locale] : t("language.followPhone")}
          role="button"
          onPress={() => setSheet("language")}
        />
        <GroupRow
          testID="prayer-language-row"
          title={t("site:prayerLanguage.group")}
          value={prayerName(s.prayerLanguage)}
          role="button"
          onPress={() => setSheet("prayer")}
        />
        <GroupItem>
          <Labelled label={t("site:profile.settings.audio.voice")}>
            <SegmentedControl<Voice>
              testID="voice"
              label={t("site:profile.settings.audio.voice")}
              value={s.voice}
              onChange={s.setVoice}
              options={[
                { key: "female", label: t("site:profile.settings.audio.female") },
                { key: "male", label: t("site:profile.settings.audio.male") },
              ]}
            />
          </Labelled>
          <Labelled label={t("profile.speed")}>
            <SegmentedControl<"1" | "1.25" | "1.5">
              testID="speed"
              label={t("profile.speed")}
              value={String(s.rate) as "1" | "1.25" | "1.5"}
              onChange={(k) => s.setRate(Number(k) as Rate)}
              options={(["1", "1.25", "1.5"] as const).map((k) => ({
                key: k,
                label: t("profile.rate", { rate: k }),
              }))}
            />
          </Labelled>
          <Text variant="meta" tone="faint">
            {t("profile.audioNoteLive")}
          </Text>
        </GroupItem>
      </Group>

      <Sheet
        visible={sheet === "language"}
        title={t("site:profile.settings.section.language")}
        onClose={() => setSheet(null)}
        testID="language-sheet"
      >
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t("site:profile.settings.section.language")}
        >
          <ListRow
            title={t("language.followPhone")}
            role="radio"
            selected={s.locale === null}
            onPress={() => {
              s.setLocale(null);
              setSheet(null);
            }}
          />
          {SUPPORTED_LOCALES.map((l) => (
            <ListRow
              key={l}
              title={LOCALE_LABELS[l]}
              lang={SPEECH_LANGUAGE[l]}
              role="radio"
              selected={s.locale === l}
              onPress={() => {
                s.setLocale(l);
                setSheet(null);
              }}
            />
          ))}
        </View>
      </Sheet>
      <Sheet
        visible={sheet === "prayer"}
        title={t("site:prayerLanguage.group")}
        onClose={() => setSheet(null)}
        testID="prayer-language-sheet"
      >
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Text variant="meta" tone="faint">
            {t("profile.prayerLanguageNote")}
          </Text>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel={t("site:prayerLanguage.group")}>
          {[null, ...PRAYER_LANGUAGES].map((l) => (
            <ListRow
              key={l ?? "auto"}
              title={prayerName(l)}
              lang={l ?? undefined}
              role="radio"
              selected={s.prayerLanguage === l}
              onPress={() => {
                s.setPrayerLanguage(l);
                setSheet(null);
              }}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}
