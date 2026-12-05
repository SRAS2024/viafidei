import Constants from "expo-constants";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Share, useWindowDimensions, View } from "react-native";

import { announceAfterClosing, type ViewRef } from "@/a11y";
import { refreshMe, signOut } from "@/account";
import { confirmDeleteAccount } from "@/account/forms";
import { Button, Notice, Screen, Text } from "@/components";
import { haptics } from "@/feedback/haptics";
import { remindersInUse, useHours } from "@/hours/availability";
import { useT } from "@/i18n";
import { useDownloads } from "@/offline/downloads";
import { Cathedral } from "@/onboarding/Cathedral";
import { Avatar } from "@/profile/Avatar";
import { Group, GroupRow } from "@/profile/Group";
import { SettingsGroup } from "@/profile/Settings";
import { AGREEMENT_URL, openExternal } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useAgreementDoc } from "@/screens/AgreementBlock";
import { useAccount, type AccountState } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { useWindowClass } from "@/theme/layout";
import { layout, space } from "@/theme/tokens";

const DOWNLOAD_URL = "https://etviafidei.com/download";
const SITE = "https://etviafidei.com";
/** Buttons and the welcome block keep a comfortable width on a tablet. */
const BUTTON_MAX = 400;
/**
 * DESIGN-1.1 §4.5, §5.1: two columns on an expanded window only, the left one 360 (the photo,
 * Your faith), the right one up to 560 (Settings, Account management): a medium window keeps
 * the phone's single column, where every name has room.
 */
const PROFILE_PANES = {
  minClass: "expanded",
  leftWidth: layout.pane,
  rightMaxWidth: 560,
} as const;

type Member = NonNullable<AccountState["user"]>;

/**
 * Profile, "just like the website" (DESIGN-1.1 §5): the photo and name at the top, then
 * Your faith, the website's Journal, Goals and Milestones, Settings, Account management
 * (Delete account last), Help & about, and Log out at the very bottom. Signed out, it is the
 * welcome made for a tab: the cathedral, Create account and Log in (§5.2).
 */
export default function ProfileScreen() {
  const user = useAccount((a) => a.user);
  useFocusEffect(
    useCallback(() => {
      void refreshMe();
    }, []),
  );
  // Two different screens, so signing out (or deleting the account) redraws a new one and
  // the screen reader lands on its "Profile" heading.
  return user ? <SignedIn key="in" user={user} /> : <SignedOut key="out" />;
}

/** Favorites, reminders and downloads, kept on this device (and with the account). */
function YourFaith() {
  const t = useT();
  const router = useNav();
  const favorites = useFavorites((f) => f.items.length);
  const hoursServed = useHours((h) => h.available);
  const reminders = useReminders(
    (r) =>
      remindersInUse(r.items, hoursServed).filter((x) => x.enabled).length +
      (r.readings.enabled ? 1 : 0),
  );
  const downloads = useDownloads((d) => d.items.length);
  return (
    <Group title={t("profile.yourFaith")} testID="group-faith">
      <GroupRow
        testID="favorites-row"
        title={t("site:profile.section.favorites")}
        value={String(favorites)}
        hint={t("profile.favoritesHint")}
        onPress={() => router.push("/favorites")}
      />
      <GroupRow
        testID="reminders-row"
        title={t("profile.reminders")}
        value={String(reminders)}
        onPress={() => router.push("/reminders")}
      />
      <GroupRow
        testID="downloads-row"
        title={t("profile.downloads")}
        value={String(downloads)}
        onPress={() => router.push("/downloads")}
      />
    </Group>
  );
}

/** The website's Journal, Goals and Milestones (no API yet): they open etviafidei.com. */
function OnTheWebsite() {
  const t = useT();
  return (
    <Group title={t("profile.onWebsite")} note={t("profile.onWebsiteNote")} testID="group-website">
      <GroupRow
        testID="journal-row"
        title={t("site:profile.tab.journal")}
        external
        onPress={() => openExternal(`${SITE}/profile/journal`)}
      />
      <GroupRow
        testID="goals-row"
        title={t("site:profile.tab.goals")}
        external
        onPress={() => openExternal(`${SITE}/profile/goals`)}
      />
      <GroupRow
        testID="milestones-row"
        title={t("site:profile.tab.milestones")}
        external
        onPress={() => openExternal(`${SITE}/profile/milestones`)}
      />
    </Group>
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

function Version() {
  return (
    <View style={{ paddingHorizontal: space.gutter, paddingTop: space.wide }}>
      <Text variant="meta" tone="faint" style={{ textAlign: "center" }} testID="version">
        Via Fidei {Constants.expoConfig?.version ?? ""}
      </Text>
    </View>
  );
}

function AccountManagement({ user }: { user: Member }) {
  const t = useT();
  const router = useNav();
  const name = `${user.firstName} ${user.lastName}`.trim();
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

function SignedIn({ user }: { user: Member }) {
  const t = useT();
  const router = useNav();
  const nameRef = useRef<ViewRef>(null);
  const { windowClass } = useWindowClass();
  const held = useAccount((a) => a.agreementRequired);
  const { doc } = useAgreementDoc();
  const [leaving, setLeaving] = useState(false);
  const name = `${user.firstName} ${user.lastName}`.trim() || user.email;

  const logOut = () => {
    if (leaving) return;
    setLeaving(true);
    haptics.light();
    void signOut().then(() => {
      // The signed-out Profile is drawn and its heading takes the screen reader (450 ms);
      // then the outcome is said.
      announceAfterClosing(t("account.signedOut"));
    });
  };

  const hero = (
    <View
      style={{
        alignItems: "center",
        paddingHorizontal: space.gutter,
        paddingTop: space.wide,
        gap: space.close,
      }}
    >
      <Avatar member={user} size={windowClass === "compact" ? 112 : 128} />
      <View style={{ gap: space.hair, alignItems: "center" }}>
        <View
          ref={nameRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={name}
          testID="profile-name"
        >
          <Text
            variant="pageTitle"
            style={{ textAlign: "center", fontSize: 30, lineHeight: 35 }}
            textBreakStrategy="balanced"
            lineBreakStrategyIOS="push-out"
          >
            {name}
          </Text>
        </View>
        {name !== user.email ? (
          <Text variant="meta" tone="faint" style={{ textAlign: "center" }} testID="profile-email">
            {user.email}
          </Text>
        ) : null}
      </View>
      {/* Never required (§7.6): the code screen is offered while the address is unverified. */}
      {!user.emailVerified ? (
        <View style={{ alignSelf: "stretch" }}>
          <Notice
            text={t("site:auth.verify.unverifiedNotice")}
            testID="account-unverified"
            action={
              <Button
                variant="secondary"
                label={t("site:auth.verify.code.enterCode")}
                testID="account-verify-email"
                onPress={() => router.push("/account/verify-email")}
              />
            }
          />
        </View>
      ) : null}
      {held && doc ? (
        <View style={{ alignSelf: "stretch" }}>
          <Notice
            text={t("account.agreementHeld")}
            action={
              <Button
                label={doc.screen.title}
                onPress={() => router.push("/account/agreement")}
                testID="account-agreement-held"
              />
            }
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen
      title={name}
      titleHidden
      headingRef={nameRef}
      testID="screen-profile"
      columns={{
        ...PROFILE_PANES,
        left: (
          <>
            {hero}
            <YourFaith />
            <OnTheWebsite />
          </>
        ),
        right: (
          <>
            <SettingsGroup />
            <AccountManagement user={user} />
            <HelpAndAbout signedIn />
          </>
        ),
      }}
      footer={
        <View style={{ paddingTop: space.related }}>
          <View
            style={{
              paddingHorizontal: space.gutter,
              width: "100%",
              maxWidth: BUTTON_MAX + space.gutter * 2,
              alignSelf: "center",
            }}
          >
            <Button
              variant="secondary"
              label={t("site:auth.signOut")}
              testID="account-sign-out"
              busy={leaving}
              block
              onPress={logOut}
            />
          </View>
          <Version />
        </View>
      }
    />
  );
}

/** Signed out: the welcome made for a tab (§5.2), then what works without an account. */
function SignedOut() {
  const t = useT();
  const router = useNav();
  const { fontScale } = useWindowDimensions();
  const welcome = (
    <View
      style={{
        alignItems: "center",
        paddingHorizontal: space.gutter,
        paddingTop: space.tight,
        gap: space.gutter,
      }}
      testID="profile-welcome"
    >
      <Cathedral width={fontScale > 1.3 ? 180 : 220} />
      <Text variant="lede" italic tone="soft" style={{ textAlign: "center" }}>
        {t("site:brand.tagline")}
      </Text>
      <View style={{ alignSelf: "stretch", alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: BUTTON_MAX, gap: space.tight }}>
          <Button
            label={t("site:auth.toRegister")}
            testID="account-sign-up"
            block
            onPress={() => {
              haptics.selection();
              router.push("/account/sign-up");
            }}
          />
          <Button
            variant="secondary"
            label={t("site:auth.signIn")}
            testID="account-sign-in"
            block
            onPress={() => router.push("/account/sign-in")}
          />
        </View>
      </View>
      <Text
        variant="note"
        tone="soft"
        style={{ textAlign: "center" }}
        textBreakStrategy="balanced"
        lineBreakStrategyIOS="push-out"
        testID="sync-note"
      >
        {t("account.syncNote")}
      </Text>
    </View>
  );
  return (
    <Screen
      title={t("site:nav.profile")}
      largeTitle
      testID="screen-profile"
      columns={{
        ...PROFILE_PANES,
        left: (
          <>
            {welcome}
            <YourFaith />
          </>
        ),
        right: (
          <>
            <SettingsGroup />
            <HelpAndAbout signedIn={false} />
          </>
        ),
      }}
      footer={<Version />}
    />
  );
}
