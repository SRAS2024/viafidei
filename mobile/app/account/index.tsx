import { useRouter } from "expo-router";
import { View } from "react-native";

import { announce } from "@/a11y";
import { signOut } from "@/account";
import { Button, ListRow, Notice, Screen, SectionHeader, Text } from "@/components";
import { useT } from "@/i18n";
import { AGREEMENT_URL, openExternal } from "@/routes/links";
import { useAgreementDoc } from "@/screens/AgreementBlock";
import { useAccount } from "@/store/account";
import { space } from "@/theme/tokens";

/** Settings › Account: who is signed in, sign out, the Agreement, Delete account. */
export default function AccountScreen() {
  const t = useT();
  const router = useRouter();
  const user = useAccount((s) => s.user);
  const held = useAccount((s) => s.agreementRequired);
  const { doc } = useAgreementDoc();

  if (!user) {
    return (
      <Screen
        header="stack"
        title={t("account.title")}
        lede={t("account.syncNote")}
        testID="screen-account"
      >
        <View
          style={{ paddingHorizontal: space.gutter, paddingTop: space.tight, gap: space.close }}
        >
          <Button
            label={t("site:auth.signIn")}
            testID="account-sign-in"
            onPress={() => router.push("/account/sign-in")}
          />
          <Button
            variant="secondary"
            label={t("site:auth.toRegister")}
            testID="account-sign-up"
            onPress={() => router.push("/account/sign-up")}
          />
        </View>
      </Screen>
    );
  }

  const name = `${user.firstName} ${user.lastName}`.trim() || user.email;
  return (
    <Screen header="stack" title={t("account.title")} testID="screen-account">
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {/* Who is signed in, centred under the title (the page opening), then the rest. */}
        <View style={{ gap: space.hair, paddingBottom: space.tight }}>
          <Text variant="cardTitle" style={{ textAlign: "center" }}>
            {t("account.signedInAs", { name })}
          </Text>
          <Text variant="meta" tone="faint" style={{ textAlign: "center" }}>
            {user.email}
          </Text>
        </View>
        {/* Never required (§7.6): the code screen is offered while the address is unverified. */}
        {!user.emailVerified ? (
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
        ) : null}
        {held && doc ? (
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
        ) : (
          <Text variant="note">{t("account.syncNote")}</Text>
        )}
      </View>
      <SectionHeader title={t("profile.agreement")} />
      <ListRow
        title={t("profile.agreement")}
        hint={doc ? undefined : t("common.opensBrowser")}
        onPress={() => (doc ? router.push("/account/agreement-text") : openExternal(AGREEMENT_URL))}
        testID="account-agreement-text"
      />
      <View style={{ padding: space.gutter, gap: space.close }}>
        <Button
          variant="secondary"
          label={t("site:auth.signOut")}
          testID="account-sign-out"
          onPress={() =>
            void signOut().then(() => {
              announce(t("account.signedOut"));
            })
          }
        />
      </View>
      <SectionHeader title={t("site:account.delete.heading")} />
      <ListRow
        title={t("site:account.delete.heading")}
        role="link"
        testID="account-delete"
        onPress={() => router.push("/account/delete")}
      />
    </Screen>
  );
}
