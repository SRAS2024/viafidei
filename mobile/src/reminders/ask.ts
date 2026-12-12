import { Linking } from "react-native";

import { askFirst } from "@/components/askFirst";
import { haptics } from "@/feedback/haptics";
import type { Translate } from "@/i18n";
import { askPermission } from "./scheduler";

/**
 * Whether the phone lets the app remind, asked when a reminder is turned on (the phone's own
 * question comes the first time). Refused, now or before, a question says so and offers the phone's
 * Settings, which alone can allow it then.
 */
export async function askToRemind(t: Translate): Promise<boolean> {
  if (await askPermission()) return true;
  haptics.error();
  askFirst(t, {
    title: t("reminders.denied"),
    yes: t("parish.openSettings"),
    plain: true,
    onYes: () => void Linking.openSettings().catch(() => undefined),
  });
  return false;
}
