import Constants from "expo-constants";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState, type RefObject } from "react";
import { Share, View } from "react-native";

import { announceAfterClosing, type ViewRef } from "@/a11y";
import { refreshMe, signOut } from "@/account";
import { confirmDeleteAccount } from "@/account/forms";
import { AnchorHeading, Button, Notice, Screen, Text, useAnchors } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useDownloads } from "@/offline/downloads";
import { Avatar } from "@/profile/Avatar";
import { Group, GroupRow } from "@/profile/Group";
import { AppearancePanel, AudioPanel, ChurchPanel, LanguagePanel } from "@/profile/Settings";
import { AGREEMENT_URL, openExternal } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useAgreementDoc } from "@/screens/AgreementBlock";
import { VerifyResend } from "@/screens/VerifyResend";
import { useAccount, type AccountState } from "@/store/account";
import { layout, space } from "@/theme/tokens";

const DOWNLOAD_URL = "https://etviafidei.com/download";
const SITE = "https://etviafidei.com";
/** The app's name in English (the stores' name where the tagline does not fit: Filipino). */
const ENGLISH_NAME = "Via Fidei - The Way of Faith";
/** The website's photo on its profile page (5.5rem). */
const AVATAR = 88;
/** Log out keeps a comfortable width on a tablet. */
const BUTTON_MAX = 400;
/** Settings read in the page's column (736), centred, as the website's settings page. */
const SETTINGS_COLUMN = {
  width: "100%",
  maxWidth: layout.column + space.gutter * 2,
  alignSelf: "center",
  paddingHorizontal: space.gutter,
} as const;

type Member = NonNullable<AccountState["user"]>;

/**
 * Profile (1.2, owner; 1.3 R1: only the member's profile and Settings): the website's profile
 * page (src/app/profile/page.tsx) with Settings inside it at the bottom. From the top: any
 * notice (an unverified email, with Enter the 6-digit code and Resend; an Agreement to accept),
 * the photo (change or remove), the name and the email, Settings and Log out as the website's
 * two small buttons, then Goals (My Goals, Completed Goals, Milestones: the website's, opened
 * there). Then Settings, as the website's settings page in its order (Language and Prayer
 * language, Appearance, Audio, Account management, Your Church) with the app's own (Downloads
 * for offline, Help & about), and Log out last, over the app's name and version. What the member
 * saved (favorites, journals, the prayers they pray and their reminders) is in the Saved tab.
 * No cathedral: the landing (stream B) is where signed-out people are; the signed-out page here
 * is only a fallback with Log in and Create account.
 */
export default function ProfileScreen() {
  const user = useAccount((a) => a.user);
  useFocusEffect(
    useCallback(() => {
      void refreshMe();
    }, []),
  );
  // Two different screens, so signing out (or deleting the account) redraws a new one and
  // the screen reader lands on its heading.
  return user ? <SignedIn key="in" user={user} /> : <SignedOut key="out" />;
}

function SignedIn({ user }: { user: Member }) {
  const t = useT();
  const nameRef = useRef<ViewRef>(null);
  const noticeRef = useRef<ViewRef>(null);
  const [leaving, setLeaving] = useState(false);
  const name = `${user.firstName} ${user.lastName}`.trim() || user.email;
  const notices = useAccountNotices(user);

  const logOut = () => {
    if (leaving) return;
    setLeaving(true);
    haptics.light();
    void signOut().then(() => {
      // What follows is drawn and its heading takes the screen reader (450 ms); then the
      // outcome is said.
      announceAfterClosing(t("account.signedOut"));
    });
  };

  return (
    <Screen
      title={name}
      titleHidden
      // A notice is the page's first words (as on the website): the screen reader starts there.
      headingRef={notices.shown ? noticeRef : nameRef}
      wide
      testID="screen-profile"
    >
      <AccountNotices notices={notices} firstRef={noticeRef} />
      <Hero user={user} name={name} nameRef={nameRef} leaving={leaving} onLogOut={logOut} />
      <Dashboard />
      <SettingsHeading />
      <View style={[SETTINGS_COLUMN, { gap: space.card }]} testID="profile-settings-panels">
        <LanguagePanel />
        <AppearancePanel />
        <AudioPanel />
        <AccountManagement user={user} />
        <ChurchPanel />
        <Downloads />
        <HelpAndAbout signedIn />
      </View>
      <LogOut leaving={leaving} onPress={logOut} />
      <About />
    </Screen>
  );
}

/**
 * The website's .vf-profile-hero: the photo, the name as the page's heading, the email, then
 * Settings (here it goes down the page to Settings) and Log out.
 */
function Hero({
  user,
  name,
  nameRef,
  leaving,
  onLogOut,
}: {
  user: Member;
  name: string;
  nameRef: RefObject<ViewRef | null>;
  leaving: boolean;
  onLogOut: () => void;
}) {
  const t = useT();
  const anchors = useAnchors();
  return (
    <View
      style={{
        alignItems: "center",
        paddingHorizontal: space.gutter,
        paddingTop: space.wide,
        paddingBottom: space.related,
      }}
      testID="profile-hero"
    >
      <View style={{ marginBottom: space.close }}>
        <Avatar member={user} size={AVATAR} />
      </View>
      <View
        ref={nameRef}
        accessible
        accessibilityRole="header"
        accessibilityLabel={name}
        testID="profile-name"
      >
        <Text
          variant="pageTitle"
          style={{ textAlign: "center" }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
        >
          {name}
        </Text>
      </View>
      {name !== user.email ? (
        <Text
          variant="meta"
          tone="faint"
          style={{ textAlign: "center", marginTop: space.hair }}
          testID="profile-email"
        >
          {user.email}
        </Text>
      ) : null}
      {/* .vf-profile-actions: the two small buttons, centred, wrapping with large text. */}
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: space.tight,
          marginTop: space.close + 2,
        }}
      >
        <Button
          variant="secondary"
          label={t("site:profile.tab.settings")}
          hint={t("profilePage.settingsHint")}
          testID="profile-settings"
          onPress={() => anchors.jumpTo("settings")}
        />
        <Button
          variant="secondary"
          label={t("site:nav.logout")}
          testID="profile-log-out"
          busy={leaving}
          onPress={onLogOut}
        />
      </View>
    </View>
  );
}

/** Which of the profile's notices show: an unverified email, an Agreement to accept. */
function useAccountNotices(user: Member) {
  const held = useAccount((a) => a.agreementRequired);
  const { doc } = useAgreementDoc();
  const heldDoc = held ? doc : null;
  const unverified = !user.emailVerified;
  return { unverified, heldDoc, shown: unverified || heldDoc !== null };
}

/**
 * The website's notices at the top of its profile (UnverifiedEmailNotice: the words, then
 * "Enter the 6-digit code" and "Resend verification email" side by side, what happened under
 * them; an Agreement to accept). The code is never required: it is offered while the address
 * is unverified. `firstRef` is the first notice's words (where the screen reader starts).
 */
function AccountNotices({
  notices,
  firstRef,
}: {
  notices: ReturnType<typeof useAccountNotices>;
  firstRef: RefObject<ViewRef | null>;
}) {
  const t = useT();
  const router = useNav();
  const { unverified, heldDoc } = notices;
  if (!notices.shown) return null;
  return (
    <View
      style={[SETTINGS_COLUMN, { gap: space.close, paddingTop: space.wide }]}
      testID="profile-notices"
    >
      {unverified ? (
        <Notice
          text={t("site:auth.verify.unverifiedNotice")}
          textRef={firstRef}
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
          textRef={unverified ? undefined : firstRef}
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

/**
 * The website's dashboard (.vf-dash), as Profile keeps it since 1.3 (R1: only the member's
 * profile and Settings): Goals (My Goals, Completed Goals, Milestones), which have no API yet
 * and open etviafidei.com (↗). What the member saved (favorites, journals, prayers) is in the
 * Saved tab.
 */
function Dashboard() {
  const t = useT();
  return (
    // One panel now: it reads in Settings' column (centred on a tablet), not stretched across.
    <View style={[SETTINGS_COLUMN, { gap: space.tight }]} testID="profile-dashboard">
      <View style={{ gap: space.card }} testID="profile-dashboard-panels">
        <Group title={t("site:profile.section.goals")} testID="group-goals">
          <GroupRow
            testID="goals-row"
            title={t("site:profile.tab.goals")}
            external
            onPress={() => openExternal(`${SITE}/profile/goals`)}
          />
          <GroupRow
            testID="completed-goals-row"
            title={t("site:profile.tab.completedGoals")}
            external
            onPress={() => openExternal(`${SITE}/profile/goals/completed`)}
          />
          <GroupRow
            testID="milestones-row"
            title={t("site:profile.tab.milestones")}
            external
            onPress={() => openExternal(`${SITE}/profile/milestones`)}
          />
        </Group>
      </View>
      <Text variant="meta" tone="faint" testID="profile-website-note">
        {t("profile.onWebsiteNote")}
      </Text>
    </View>
  );
}

/** "Settings", where the hero's Settings button takes the page and the screen reader. */
function SettingsHeading() {
  const t = useT();
  return (
    <View
      style={{
        alignItems: "center",
        paddingHorizontal: space.gutter,
        paddingTop: space.section,
        paddingBottom: space.wide,
      }}
    >
      <AnchorHeading id="settings" title={t("site:profile.tab.settings")} />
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
  // "Are you sure?", then the password (app/account/delete.tsx).
  const confirmDelete = () => confirmDeleteAccount(t, () => router.push("/account/delete"));
  return (
    <Group title={t("profile.accountManagement")} testID="group-account">
      <GroupRow
        testID="name-row"
        title={t("account.name.title")}
        value={name || undefined}
        onPress={() => router.push("/account/name")}
      />
      <GroupRow
        testID="password-row"
        title={t("site:account.password.heading")}
        onPress={() => router.push("/account/password")}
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

/** Log out, the last thing on the page. */
function LogOut({ leaving, onPress }: { leaving: boolean; onPress: () => void }) {
  const t = useT();
  return (
    <View
      style={{
        width: "100%",
        maxWidth: BUTTON_MAX + space.gutter * 2,
        alignSelf: "center",
        paddingHorizontal: space.gutter,
        paddingTop: space.related,
      }}
    >
      <Button
        variant="secondary"
        label={t("site:nav.logout")}
        testID="account-sign-out"
        busy={leaving}
        block
        onPress={onPress}
      />
    </View>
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

/**
 * Signed out (a moment after Log out or Delete account, before the landing takes over): no
 * cathedral (that welcome is the landing's), Log in and Create account, then what works
 * without an account.
 */
function SignedOut() {
  const t = useT();
  const router = useNav();
  return (
    <Screen title={t("site:nav.profile")} wide testID="screen-profile">
      <View
        style={{
          width: "100%",
          maxWidth: BUTTON_MAX + space.gutter * 2,
          alignSelf: "center",
          paddingHorizontal: space.gutter,
          gap: space.tight,
        }}
        testID="profile-signed-out"
      >
        <Text
          variant="note"
          tone="soft"
          style={{ textAlign: "center", marginBottom: space.tight }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
          testID="sync-note"
        >
          {t("account.syncNote")}
        </Text>
        <Button
          label={t("site:auth.signIn")}
          testID="account-sign-in"
          block
          onPress={() => router.push("/account/sign-in")}
        />
        <Button
          variant="secondary"
          label={t("site:auth.toRegister")}
          testID="account-sign-up"
          block
          onPress={() => {
            haptics.selection();
            router.push("/account/sign-up");
          }}
        />
      </View>
      <SettingsHeading />
      <View style={[SETTINGS_COLUMN, { gap: space.card }]} testID="profile-settings-panels">
        <LanguagePanel />
        <AppearancePanel />
        <AudioPanel />
        <ChurchPanel />
        <Downloads />
        <HelpAndAbout signedIn={false} />
      </View>
      <About />
    </Screen>
  );
}
