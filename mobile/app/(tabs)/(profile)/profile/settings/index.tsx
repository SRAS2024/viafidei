import Constants from "expo-constants";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Share, View } from "react-native";

import { refreshMe } from "@/account";
import { confirmDeleteAccount } from "@/account/forms";
import { Button, Notice, Screen, Text } from "@/components";
import { useT } from "@/i18n";
import { useDownloads } from "@/offline/downloads";
import { Group, GroupRow } from "@/profile/Group";
import { ErasePrayerStreakRow } from "@/profile/PrayerStreak";
import { AppearancePanel, AudioPanel, ChurchPanel, LanguagePanel } from "@/profile/Settings";
import { AGREEMENT_URL, openExternal } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useAgreementDoc } from "@/screens/AgreementBlock";
import { VerifyResend } from "@/screens/VerifyResend";
import { useAccount, type AccountState } from "@/store/account";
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

type Member = NonNullable<AccountState["user"]>;

/**
 * Profile settings (1.4, design D3): the settings that stood at the bottom of Profile, on their
 * own page, slid in from the right with the Back arrow. From the top: any notice (an unverified
 * email, with Enter the 6-digit code and Resend; an Agreement to accept), then the website's
 * settings page in its order (Language and Prayer language, Appearance, Audio, Account
 * management, Your Church) with the app's own (Downloads for offline, Help & about, the prayer
 * streak's erase row), over the app's name and version. Signed out (the moment before the
 * landing takes over) it shows what works without an account.
 */
export default function ProfileSettingsScreen() {
  const t = useT();
  const user = useAccount((a) => a.user);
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
        {user ? <AccountManagement user={user} /> : null}
        <ChurchPanel />
        <Downloads />
        <HelpAndAbout signedIn={user !== null} />
        <ErasePrayerStreakRow />
      </View>
      <About />
    </Screen>
  );
}

/**
 * The website's notices at the top of its profile (UnverifiedEmailNotice: the words, then
 * "Enter the 6-digit code" and "Resend verification email" side by side, what happened under
 * them; an Agreement to accept). The code is never required: it is offered while the address
 * is unverified.
 */
function AccountNotices({ user }: { user: Member }) {
  const t = useT();
  const router = useNav();
  const held = useAccount((a) => a.agreementRequired);
  const { doc } = useAgreementDoc();
  const heldDoc = held ? doc : null;
  const unverified = !user.emailVerified;
  if (!unverified && !heldDoc) return null;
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
                  onPress={() => router.push("/account/verify-email")}
                />
              }
              // Verified meanwhile (another device, the email's link): the notice goes.
              onVerified={() => void refreshMe()}
              testID="account-verify-resend"
            />
          }
        />
      ) : null}
      {heldDoc ? (
        <Notice
          text={t("account.agreementHeld")}
          action={
            <Button
              label={heldDoc.screen.title}
              onPress={() => router.push("/account/agreement")}
              testID="account-agreement-held"
            />
          }
        />
      ) : null}
    </View>
  );
}

/** The Agreement: in the app once loaded; until then (offline) the website's page. */
function AgreementRow() {
  const t = useT();
  const router = useNav();
  const { doc } = useAgreementDoc();
  return (
    <GroupRow
      testID="agreement-row"
      title={t("profile.agreement")}
      external={!doc}
      onPress={() => (doc ? router.push("/account/agreement-text") : openExternal(AGREEMENT_URL))}
    />
  );
}

/** The website's Account panel (name, password, email, the Agreement, Delete account last). */
function AccountManagement({ user }: { user: Member }) {
  const t = useT();
  const router = useNav();
  const name = `${user.firstName} ${user.lastName}`.trim();
  // "Are you sure?", then the password (../account/delete.tsx).
  const confirmDelete = () => confirmDeleteAccount(t, () => router.push("/profile/account/delete"));
  return (
    <Group title={t("profile.accountManagement")} testID="group-account">
      <GroupRow
        testID="name-row"
        title={t("account.name.title")}
        value={name || undefined}
        onPress={() => router.push("/profile/settings/name")}
      />
      <GroupRow
        testID="password-row"
        title={t("site:account.password.heading")}
        onPress={() => router.push("/profile/settings/password")}
      />
      <GroupRow
        testID="email-row"
        title={t("site:auth.email")}
        value={user.emailVerified ? t("profile.email.verified") : t("profile.email.notVerified")}
        onPress={user.emailVerified ? undefined : () => router.push("/account/verify-email")}
      />
      <AgreementRow />
      <GroupRow
        testID="delete-row"
        title={t("site:account.delete.heading")}
        role="button"
        destructive
        onPress={confirmDelete}
      />
    </Group>
  );
}

/**
 * What is kept on this phone for offline (1.3: the prayers and their reminders are in Saved ›
 * Prayers & Devotions, so this group keeps only Downloads).
 */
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

function HelpAndAbout({ signedIn }: { signedIn: boolean }) {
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
      {/* Signed in, the Agreement sits under Account management; signed out, here. */}
      {signedIn ? null : <AgreementRow />}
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
