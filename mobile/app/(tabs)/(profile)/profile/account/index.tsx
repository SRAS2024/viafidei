import { useRef } from "react";

import type { ViewRef } from "@/a11y";
import { confirmDeleteAccount } from "@/account/forms";
import { Screen, useScreenFocus } from "@/components";
import { MenuRows } from "@/explore/MenuRows";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";

/**
 * Account management (1.4, the owner; design D4): under the page's heading, three centred rows
 * in the look of the ≡ menu: Delete account (red, and the word says it), Privacy Policy, Terms
 * & Conditions. Each slides a page of the app in, inside this tab, with the Back arrow.
 */
export default function AccountManagementScreen() {
  const t = useT();
  return (
    <Screen header="stack" title={t("profile.accountManagement")} testID="screen-profile-account">
      <AccountRows />
    </Screen>
  );
}

function AccountRows() {
  const t = useT();
  const nav = useNav();
  const focus = useScreenFocus();
  const deleteRow = useRef<ViewRef>(null);

  // "Delete your account?" first (the system's alert), then the page that asks the password.
  const confirmDelete = () =>
    confirmDeleteAccount(t, () => {
      // The question stood between the press and the page it opens: the row is noted again, so
      // Back from the password brings the screen reader to Delete account, not to the heading.
      focus?.notePress(deleteRow);
      nav.push("/profile/account/delete");
    });

  return (
    <MenuRows
      testIDPrefix="account"
      landingKey="delete"
      landingRef={deleteRow}
      rows={[
        {
          key: "delete",
          label: t("site:account.delete.heading"),
          role: "button",
          tone: "danger",
          onPress: confirmDelete,
        },
        {
          key: "privacy",
          label: t("privacy.title"),
          onPress: () => nav.push("/profile/account/privacy"),
        },
        {
          key: "terms",
          label: t("terms.title"),
          onPress: () => nav.push("/profile/account/terms"),
        },
      ]}
    />
  );
}
