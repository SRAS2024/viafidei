import Constants from "expo-constants";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Share, View } from "react-native";

import { announceAfterClosing } from "@/a11y";
import { refreshMe } from "@/account";
import { useMember, useWhileSignedIn, type Member } from "@/account/useMember";
import { Button, Notice, Screen, Text, useScreenFocus } from "@/components";
import { useT } from "@/i18n";
import { useDownloads } from "@/offline/downloads";
import { Group, GroupRow } from "@/profile/Group";
import { LogOutEverywhere } from "@/profile/LogOutEverywhere";
import { ErasePrayerStreakRow } from "@/profile/PrayerStreak";
import { AppearancePanel, AudioPanel, ChurchPanel, LanguagePanel } from "@/profile/Settings";
import { useNav } from "@/routes/nav";
import { VerifyResend } from "@/screens/VerifyResend";
import { useAccount } from "@/store/account";
import { layout, space } from "@/theme/tokens";

const DOWNLOAD_URL = "https://etviafidei.com/download";
/** The app's name in English (the stores' name where the tagline does not fit: Filipino). */
const ENGLISH_NAME = "Via Fidei - The Way of Faith";
/** Settings read in the page's column (736), centred, as the website's settings page. */
const SETTINGS_COLUMN = {
  width: "100%",
  maxWidth: layout.column + space.gutter * 2,
  alignSelf: "center",
  paddingHorizontal: space.gutter,
} as const;

/**
 * Profile settings (1.4, design D3): a page of the Profile tab, slid in from the right with the
 * Back arrow. From the top: any notice (an unverified email, with Enter the 6-digit code and
 * Resend; a new version of the terms to agree to), then the panels: Language, Appearance,
 * Audio, Your Church, the member's own details (name, email, password, Log out of every
 * device), Downloads for offline, Help & about, and the prayer streak's erase row while there
 * are days to erase; the app's name and version close the page. Deleting the account and the
 * two legal pages are under Profile's Account management.
 *
 * When the login ends while the page is open, it stays as it is until the landing takes over.
 */
export default function ProfileSettingsScreen() {
  const t = useT();
  const user = useMember();
  // The email's state and the name, as the server has them now.
  useFocusEffect(
    useCallback(() => {
      void refreshMe();
    }, []),
  );
  return (
    <Screen header="stack" title={t("profilePage.settings")} wide testID="screen-profile-settings">
      {user ? <AccountNotices user={user} /> : null}
      <View style={[SETTINGS_COLUMN, { gap: space.card }]} testID="profile-settings-panels">
        <LanguagePanel />
        <AppearancePanel />
        <AudioPanel />
        <ChurchPanel />
        {user ? <YourDetails user={user} /> : null}
        <Downloads />
        <HelpAndAbout />
        <ErasePrayerStreakRow />
      </View>
      <About />
    </Screen>
  );
}

/**
 * What waits for the member, over the panels: the website's notice of an unverified email (the
 * words, then "Enter the 6-digit code" and "Resend verification email" side by side, what
 * happened under them; the code is never required, only offered), and a version of the terms
 * that still has to be agreed to, which the app also asks by itself once per launch.
 */
function AccountNotices({ user }: { user: Member }) {
  const t = useT();
  const router = useNav();
  const focus = useScreenFocus();
  const held = useWhileSignedIn(useAccount((a) => a.agreementRequired));
  const unverified = !user.emailVerified;
  // Verified meanwhile (another device, the email's link), found when Resend was pressed: the
  // notice goes from under the screen reader, so the heading takes it, and the answer is said.
  // The Email row shows it.
  const verifiedAlready = () => {
    focus?.focusHeading();
    announceAfterClosing(t("site:auth.verify.alreadyVerified"));
  };
  if (!unverified && !held) return null;
  return (
    <View
      style={[SETTINGS_COLUMN, { gap: space.close, paddingBottom: space.card }]}
      testID="profile-notices"
    >
      {unverified ? (
        <Notice
          text={t("site:auth.verify.unverifiedNotice")}
          testID="account-unverified"
          action={
            <VerifyResend
              inline
              before={
                <Button
                  variant="secondary"
                  label={t("site:auth.verify.code.enterCode")}
                  testID="account-verify-email"
                  onPress={() => router.push("/profile/settings/email")}
                />
              }
              onVerified={verifiedAlready}
              testID="account-verify-resend"
            />
          }
        />
      ) : null}
      {held ? (
        <Notice
          text={t("account.agreementHeld")}
          testID="account-agreement-notice"
          action={
            <Button
              label={t("terms.title")}
              onPress={() => router.push("/account/agreement")}
              testID="account-agreement-held"
            />
          }
        />
      ) : null}
    </View>
  );
}

/**
 * The member's own details: the name, the email address with its state (while it is unverified
 * the row opens the page of the 6-digit code), the password, and every login at once.
 */
function YourDetails({ user }: { user: Member }) {
  const t = useT();
  const router = useNav();
  const name = `${user.firstName} ${user.lastName}`.trim();
  return (
    <Group title={t("profilePage.details")} testID="group-details">
      <GroupRow
        testID="name-row"
        title={t("account.name.title")}
        value={name || undefined}
        onPress={() => router.push("/profile/settings/name")}
      />
      <GroupRow
        testID="email-row"
        title={t("site:auth.email")}
        detail={user.email}
        value={user.emailVerified ? t("profile.email.verified") : t("profile.email.notVerified")}
        onPress={user.emailVerified ? undefined : () => router.push("/profile/settings/email")}
      />
      <GroupRow
        testID="password-row"
        title={t("site:account.password.heading")}
        onPress={() => router.push("/profile/settings/password")}
      />
      <LogOutEverywhere />
    </Group>
  );
}

/** What is kept on this phone for offline. The prayers and their reminders are in Saved. */
function Downloads() {
  const t = useT();
  const router = useNav();
  const downloads = useDownloads((d) => d.items.length);
  return (
    <Group title={t("profilePage.downloadsGroup")} testID="group-downloads">
      <GroupRow
        testID="downloads-row"
        title={t("profile.downloads")}
        value={String(downloads)}
        onPress={() => router.push("/downloads")}
      />
    </Group>
  );
}

function HelpAndAbout() {
  const t = useT();
  const router = useNav();
  return (
    <Group title={t("profile.helpAbout")} testID="group-help">
      <GroupRow
        testID="support-row"
        title={t("profile.support")}
        onPress={() => router.push("/support")}
      />
      <GroupRow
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
      <GroupRow
        testID="sources-row"
        title={t("site:sources.title")}
        onPress={() => router.push("/sources")}
      />
    </Group>
  );
}

/** The app's name (as the stores show it) and its version. */
function About() {
  const t = useT();
  // The name as the stores show it in this language: "Via Fidei - " and the website's tagline
  // (store/README.md); Latin, whose tagline is the same two words, "Via Fidei" alone.
  const name = t("profilePage.appName");
  return (
    <View
      style={{
        alignItems: "center",
        gap: 2,
        paddingHorizontal: space.gutter,
        paddingTop: space.wide,
      }}
      testID="about"
    >
      <Text
        variant="meta"
        tone="soft"
        lang={name === ENGLISH_NAME && t.locale !== "en" ? "en" : undefined}
        style={{ textAlign: "center" }}
        testID="app-name"
      >
        {name}
      </Text>
      <Text variant="meta" tone="faint" style={{ textAlign: "center" }} testID="version">
        {t("profilePage.version", { version: Constants.expoConfig?.version ?? "" })}
      </Text>
    </View>
  );
}
