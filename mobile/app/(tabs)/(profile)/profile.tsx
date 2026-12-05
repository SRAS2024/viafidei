import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Share, View } from "react-native";

import {
  Labelled,
  ListRow,
  Screen,
  SectionHeader,
  SegmentedControl,
  Sheet,
  Text,
} from "@/components";
import { LOCALE_LABELS, SPEECH_LANGUAGE, SUPPORTED_LOCALES, useT } from "@/i18n";
import { remindersInUse, useHours } from "@/hours/availability";
import { AGREEMENT_URL, openExternal } from "@/routes/links";
import { useAgreementDoc } from "@/screens/AgreementBlock";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { useDownloads } from "@/offline/downloads";
import { useReminders } from "@/store/reminders";
import {
  PRAYER_LANGUAGES,
  useSettings,
  type Appearance,
  type PrayerLanguage,
  type Rate,
  type Voice,
} from "@/store/settings";
import { space } from "@/theme/tokens";

const DOWNLOAD_URL = "https://etviafidei.com/download";

/** Profile: settings, favorites, what comes next, sharing the app, and Sources at the foot. */
export default function ProfileScreen() {
  const t = useT();
  const router = useRouter();
  const s = useSettings();
  const favorites = useFavorites((f) => f.items.length);
  const user = useAccount((a) => a.user);
  const hoursServed = useHours((h) => h.available);
  const reminders = useReminders(
    (r) =>
      remindersInUse(r.items, hoursServed).filter((x) => x.enabled).length +
      (r.readings.enabled ? 1 : 0),
  );
  const downloads = useDownloads((d) => d.items.length);
  const { doc: agreement } = useAgreementDoc();
  const [sheet, setSheet] = useState<"language" | "prayer" | null>(null);
  const prayerName = (l: PrayerLanguage | null) =>
    l ? t(`site:prayerLanguage.${l}`) : t("profile.prayerLanguageAuto");

  return (
    <Screen title={t("site:nav.profile")} testID="screen-profile">
      <SectionHeader title={t("site:nav.settings")} />
      <View style={{ padding: space.gutter }}>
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
      </View>
      <ListRow
        testID="language-row"
        title={t("site:profile.settings.section.language")}
        value={s.locale ? LOCALE_LABELS[s.locale] : t("language.followPhone")}
        role="button"
        onPress={() => setSheet("language")}
      />
      <ListRow
        testID="prayer-language-row"
        title={t("site:prayerLanguage.group")}
        value={prayerName(s.prayerLanguage)}
        role="button"
        onPress={() => setSheet("prayer")}
      />
      <View style={{ padding: space.gutter, gap: space.gutter }}>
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
      </View>

      <SectionHeader title={t("site:profile.section.favorites")} />
      <ListRow
        testID="favorites-row"
        title={t("site:profile.section.favorites")}
        value={String(favorites)}
        hint={t("profile.favoritesHint")}
        onPress={() => router.push("/favorites")}
      />

      <SectionHeader title={t("profile.account")} />
      <ListRow
        testID="account-row"
        title={user ? t("account.title") : t("profile.signIn")}
        value={user ? `${user.firstName} ${user.lastName}`.trim() || user.email : undefined}
        onPress={() => router.push("/account")}
      />
      <ListRow
        testID="reminders-row"
        title={t("profile.reminders")}
        value={reminders ? String(reminders) : undefined}
        onPress={() => router.push("/reminders")}
      />
      <ListRow
        testID="downloads-row"
        title={t("profile.downloads")}
        value={downloads ? String(downloads) : undefined}
        onPress={() => router.push("/downloads")}
      />
      <ListRow
        testID="support-row"
        title={t("profile.support")}
        onPress={() => router.push("/support")}
      />
      {/* The text in the app once it is loaded; until then (offline) the website's page. */}
      <ListRow
        testID="agreement-row"
        title={t("profile.agreement")}
        hint={agreement ? undefined : t("common.opensBrowser")}
        onPress={() =>
          agreement ? router.push("/account/agreement-text") : openExternal(AGREEMENT_URL)
        }
      />

      <SectionHeader title={t("profile.shareApp")} />
      <ListRow
        testID="share-app"
        title={t("profile.shareApp")}
        detail={t("profile.shareAppDetail")}
        role="button"
        onPress={() =>
          void Share.share({
            message: DOWNLOAD_URL,
            url: DOWNLOAD_URL,
            title: t("profile.shareAppTitle"),
          })
        }
      />

      {/* Discreet, at the very bottom (the website keeps Sources in its footer). */}
      <View style={{ paddingTop: space.related }}>
        <ListRow
          testID="sources-row"
          title={t("site:sources.title")}
          onPress={() => router.push("/sources")}
        />
      </View>
      {/* Centred at the foot, as the website's fine print. */}
      <View style={{ padding: space.gutter, paddingTop: space.wide }}>
        <Text variant="meta" tone="faint" style={{ textAlign: "center" }}>
          Via Fidei {Constants.expoConfig?.version ?? ""}
        </Text>
      </View>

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
    </Screen>
  );
}
