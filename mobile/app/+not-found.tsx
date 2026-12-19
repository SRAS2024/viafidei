import { View } from "react-native";

import { Button, Screen, Text } from "@/components";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { space } from "@/theme/tokens";

/**
 * The app's own page for an address it does not have (never "Unmatched Route"). It shows no saved
 * copy, so offline the line under its bar says what holds there, signed in or out (polish lane
 * data, round 5: signed out, it said "Showing saved copies" again after round 4).
 */
export default function NotFound() {
  const t = useT();
  const router = useNav();
  return (
    <Screen header="stack" title={t("notFound.title")} offline="connect">
      <View style={{ paddingHorizontal: space.gutter, gap: space.wide }}>
        <Text variant="body" tone="soft">
          {t("notFound.body")}
        </Text>
        {/* To the tabs that are under this page: put in its place, the main page came with a
            second set of tabs over them. */}
        <Button label={t("notFound.action")} onPress={() => router.dismissTo("/")} />
      </View>
    </Screen>
  );
}
