import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { View } from "react-native";

import { announceAfterClosing, type ViewRef } from "@/a11y";
import { refreshMe, signOut } from "@/account";
import { Button, Screen, Text } from "@/components";
import { MenuRows } from "@/explore/MenuRows";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { Avatar } from "@/profile/Avatar";
import { PrayerStreak } from "@/profile/PrayerStreak";
import { useNav } from "@/routes/nav";
import { useAccount, type AccountState } from "@/store/account";
import { space } from "@/theme/tokens";

/** The website's photo on its profile page (5.5rem). */
const AVATAR = 88;
/** Log in and Create account keep a comfortable width on a tablet. */
const BUTTON_MAX = 400;

type Member = NonNullable<AccountState["user"]>;

/**
 * Profile (1.4, the owner; design D1): the member's photo (change or remove), their name, the
 * prayer streak while there is one, and under them one list of centred rows in the look of the
 * ≡ menu: Goals, Milestones, Profile settings, Account management and, last, Log out. Nothing
 * else: what was here has a page of its own, slid in from the right with the Back arrow
 * (app/(tabs)/(profile)/profile/…), where Back brings the screen reader to the row pressed.
 *
 * The screen reader starts on the name, the page's heading. Log out is a button: it signs out
 * at once, and the landing takes over.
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
  const nav = useNav();
  const nameRef = useRef<ViewRef>(null);
  const [leaving, setLeaving] = useState(false);
  const name = `${user.firstName} ${user.lastName}`.trim() || user.email;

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
    <Screen title={name} titleHidden headingRef={nameRef} testID="screen-profile">
      {/* The website's .vf-profile-hero: the photo, then the name as the page's heading. */}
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
        <PrayerStreak />
      </View>
      <MenuRows
        testIDPrefix="profile"
        rows={[
          {
            key: "goals",
            label: t("site:profile.section.goals"),
            onPress: () => nav.push("/profile/goals"),
          },
          {
            key: "milestones",
            label: t("site:profile.tab.milestones"),
            onPress: () => nav.push("/profile/milestones"),
          },
          {
            key: "settings",
            label: t("profilePage.settings"),
            onPress: () => nav.push("/profile/settings"),
          },
          {
            key: "account",
            label: t("profile.accountManagement"),
            onPress: () => nav.push("/profile/account"),
          },
          {
            key: "log-out",
            testID: "account-sign-out",
            label: t("site:nav.logout"),
            role: "button",
            busy: leaving,
            onPress: logOut,
          },
        ]}
      />
    </Screen>
  );
}

/**
 * Signed out (a moment after Log out or Delete account, before the landing takes over): no
 * cathedral (that welcome is the landing's), Log in and Create account.
 */
function SignedOut() {
  const t = useT();
  const router = useNav();
  return (
    <Screen title={t("site:nav.profile")} testID="screen-profile">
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
    </Screen>
  );
}
