import { Pressable } from "react-native";

import { Text } from "@/components/Text";
import { useT } from "@/i18n";

/**
 * The "Complete" button at the top right of a prayer opened from a reminder (?session=<id>):
 * 1.2 contract. Stream A's Screen header draws it when the page has a session param; stream D
 * makes it record the day's prayer as done, say so, and go back.
 */
export function SessionCompleteButton({ reminderId }: { reminderId: string }) {
  const t = useT();
  void reminderId;
  return (
    <Pressable accessibilityRole="button" testID="session-complete">
      <Text variant="label">{t("site:nav.home")}</Text>
    </Pressable>
  );
}
