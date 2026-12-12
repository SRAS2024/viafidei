import { View } from "react-native";

import { Button, Screen, Text } from "@/components";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { space } from "@/theme/tokens";

/** The app's own page for an address it does not have (never "Unmatched Route"). */
export default function NotFound() {
  const t = useT();
  const router = useNav();
  return (
    <Screen header="stack" title={t("notFound.title")}>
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
