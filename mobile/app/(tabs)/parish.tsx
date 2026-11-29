import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Button, Screen, TextField } from "@/components";
import { useT } from "@/i18n";
import { space } from "@/theme/tokens";

/** Parish: find a parish by name or town (part B adds My parish and parishes near me). */
export default function ParishScreen() {
  const t = useT();
  const router = useRouter();
  const [q, setQ] = useState("");
  const go = () => {
    if (q.trim()) router.push({ pathname: "/search", params: { q: q.trim(), types: "parish" } });
  };
  return (
    <Screen title={t("tabs.parish")} lede={t("tabs.parish.lede")} testID="screen-parish">
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        <TextField
          label={t("site:search.group.parishes")}
          value={q}
          onChangeText={setQ}
          onSubmitEditing={go}
          returnKeyType="search"
          autoCorrect={false}
          testID="parish-query"
        />
        <View style={{ flexDirection: "row" }}>
          <Button label={t("site:nav.search")} onPress={go} disabled={!q.trim()} />
        </View>
      </View>
    </Screen>
  );
}
