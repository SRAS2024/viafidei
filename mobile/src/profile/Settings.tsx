import { useRef, useState } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { Labelled, ListRow, SegmentedControl, Sheet, speedLabel, Text } from "@/components";
import { LOCALE_LABELS, SPEECH_LANGUAGE, SUPPORTED_LOCALES, useT, type MessageKey } from "@/i18n";
import {
  CHURCHES,
  PRAYER_LANGUAGES,
  useSettings,
  type Appearance,
  type Church,
  type PrayerLanguage,
  type Rate,
  type Voice,
} from "@/store/settings";
import { space } from "@/theme/tokens";
import { Group, GroupItem, GroupRow } from "./Group";

const churchName = (key: Church): MessageKey => `church.${key}` as MessageKey;

/**
 * The settings of the website's settings page (src/app/profile/settings/page.tsx) as panels of
 * Profile settings (app/(tabs)/(profile)/profile/settings), in its order: Language, Appearance,
 * Audio (the voice and speed of Pray along), Your Church. The app's own words stay: the prayer
 * language with the language, the speed with the voice. Kept on this device, and with the
 * account when signed in (src/sync/account.ts). The choices' own feedback (selection haptics)
 * belongs to the shared controls (SegmentedControl and ListRow).
 */
export function LanguagePanel() {
  const t = useT();
  const s = useSettings();
  const [sheet, setSheet] = useState<"language" | "prayer" | null>(null);
  const languageRow = useRef<ViewRef>(null);
  const prayerRow = useRef<ViewRef>(null);
  const prayerName = (l: PrayerLanguage | null) =>
    l ? t(`site:prayerLanguage.${l}`) : t("profile.prayerLanguageAuto");
  return (
    <>
      <Group
        title={t("site:profile.settings.section.language")}
        fineprint={t("site:profile.settings.languageHint")}
        testID="group-language"
      >
        <GroupRow
          focusRef={languageRow}
          testID="language-row"
          title={t("site:profile.settings.section.language")}
          value={s.locale ? LOCALE_LABELS[s.locale] : t("language.followPhone")}
          role="button"
          onPress={() => setSheet("language")}
        />
        <GroupRow
          focusRef={prayerRow}
          testID="prayer-language-row"
          title={t("site:prayerLanguage.group")}
          value={prayerName(s.prayerLanguage)}
          role="button"
          onPress={() => setSheet("prayer")}
        />
      </Group>
      <Sheet
        visible={sheet === "language"}
        title={t("site:profile.settings.section.language")}
        onClose={() => setSheet(null)}
        opener={languageRow}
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
        opener={prayerRow}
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

/** The website's Appearance panel: Light, Dark, or the device's own (the app's third choice). */
export function AppearancePanel() {
  const t = useT();
  const appearance = useSettings((s) => s.appearance);
  const setAppearance = useSettings((s) => s.setAppearance);
  return (
    <Group
      title={t("site:profile.settings.section.appearance")}
      body={t("site:profile.settings.section.appearance.body")}
      testID="group-settings"
    >
      <GroupItem>
        <SegmentedControl<Appearance>
          testID="appearance"
          label={t("site:profile.settings.section.appearance")}
          value={appearance}
          onChange={setAppearance}
          options={[
            { key: "light", label: t("appearance.light") },
            { key: "dark", label: t("appearance.dark") },
            { key: "system", label: t("appearance.system") },
          ]}
        />
      </GroupItem>
    </Group>
  );
}

/** The website's Audio panel (the voice that prays along), with the app's speed. */
export function AudioPanel() {
  const t = useT();
  const s = useSettings();
  return (
    <Group
      title={t("site:profile.settings.section.audio")}
      body={t("site:profile.settings.section.audio.body")}
      fineprint={t("profile.audioNoteLive")}
      testID="group-audio"
    >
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
              label: speedLabel(t, Number(k)),
            }))}
          />
        </Labelled>
      </GroupItem>
    </Group>
  );
}

/**
 * The website's Catholic rite panel ("Your Church"): the Church whose calendar is shown, the
 * same choice as the calendar's own (one setting).
 */
export function ChurchPanel() {
  const t = useT();
  const church = useSettings((s) => s.church);
  const setChurch = useSettings((s) => s.setChurch);
  const [open, setOpen] = useState(false);
  const churchRow = useRef<ViewRef>(null);
  return (
    <>
      <Group title={t("site:rite.label")} body={t("site:rite.help")} testID="group-church">
        <GroupRow
          focusRef={churchRow}
          testID="church-row"
          title={t("calendar.church")}
          value={t(churchName(church))}
          hint={t("calendar.churchHint")}
          role="button"
          onPress={() => setOpen(true)}
        />
      </Group>
      <Sheet
        visible={open}
        title={t("calendar.church")}
        onClose={() => setOpen(false)}
        opener={churchRow}
        testID="church-sheet"
      >
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Text variant="meta" tone="faint">
            {t("calendar.churchNote")}
          </Text>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel={t("calendar.church")}>
          {CHURCHES.map((c) => (
            <ListRow
              key={c}
              testID={`church-${c}`}
              title={t(churchName(c))}
              role="radio"
              selected={church === c}
              onPress={() => {
                setChurch(c);
                setOpen(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}
