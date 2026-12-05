import { useT } from "@/i18n";
import { PermissionStep } from "@/onboarding/PermissionStep";
import { askPermission } from "@/reminders/scheduler";

/**
 * First open, step 2 (DESIGN-1.1 §3.2): why Via Fidei asks to send notifications, then the
 * system's alert, through the reminders' own request (it makes Android's channel first).
 */
export default function NotificationsStep() {
  const t = useT();
  return (
    <PermissionStep
      step="notifications"
      glyph="bell"
      title={t("onboarding.notifications.title")}
      body={t("onboarding.notifications.body")}
      ask={askPermission}
    />
  );
}
