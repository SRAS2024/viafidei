import Constants from "expo-constants";
import { useState } from "react";
import { View } from "react-native";

import { ListRow, Screen, SectionHeader, SegmentedControl, Sheet, Text } from "@/components";
import { LOCALE_LABELS, SPEECH_LANGUAGE, SUPPORTED_LOCALES, useT } from "@/i18n";
import { useSettings, type Appearance } from "@/store/settings";
import { space } from "@/theme/tokens";

/** Profile: appearance and language now; part B adds sign-in, saved items, reminders, support. */
export default function ProfileScreen() {
  const t = useT();
  const appearance = useSettings((s) => s.appearance);
  const setAppearance = useSettings((s) => s.setAppearance);
  const chosen = useSettings((s) => s.locale);
  const setLocale = useSettings((s) => s.setLocale);
  const [languageOpen, setLanguageOpen] = useState(false);

  return (
    <Screen title={t("site:nav.profile")} testID="screen-profile">
      <SectionHeader title={t("site:profile.settings.section.appearance")} />
      <View style={{ padding: space.gutter }}>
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
      </View>
      <SectionHeader title={t("site:profile.settings.section.language")} />
      <ListRow
        testID="language-row"
        title={t("site:profile.settings.section.language")}
        value={chosen ? LOCALE_LABELS[chosen] : t("language.followPhone")}
        role="button"
        onPress={() => setLanguageOpen(true)}
      />
      <View style={{ padding: space.gutter }}>
        <Text variant="meta" tone="faint">
          Via Fidei {Constants.expoConfig?.version ?? ""}
        </Text>
      </View>
      <Sheet
        visible={languageOpen}
        title={t("site:profile.settings.section.language")}
        onClose={() => setLanguageOpen(false)}
        testID="language-sheet"
      >
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t("site:profile.settings.section.language")}
        >
          <ListRow
            title={t("language.followPhone")}
            role="radio"
            selected={chosen === null}
            onPress={() => {
              setLocale(null);
              setLanguageOpen(false);
            }}
          />
          {SUPPORTED_LOCALES.map((l) => (
            <ListRow
              key={l}
              title={LOCALE_LABELS[l]}
              lang={SPEECH_LANGUAGE[l]}
              role="radio"
              selected={chosen === l}
              onPress={() => {
                setLocale(l);
                setLanguageOpen(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
