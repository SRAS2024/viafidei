import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { ItemDetail } from "@/api/types";
import { AnswerProblem, Screen, Skeleton } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { failureTitle } from "@/screens/ItemScreen";
import { space } from "@/theme/tokens";

/** The stable link https://etviafidei.com/i/<id>: resolves the id, then opens the item's page. */
export default function StableLink() {
  const t = useT();
  const router = useNav();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useApiResource<ItemDetail>(id ? `/items/by-id/${encodeURIComponent(id)}` : null, {
    keep: true,
  });
  useEffect(() => {
    if (item.data) {
      const path = pathForItem(item.data);
      router.replace(path ?? "/");
    }
  }, [item.data, router]);
  return (
    <Screen
      header="stack"
      align="start"
      title={t(item.error ? failureTitle(item.error.code) : "site:common.loading")}
      titlePending={!item.error}
    >
      {item.error ? (
        <View style={{ padding: space.gutter }}>
          {/* Once it is here, the item's own page takes this one's place. */}
          <AnswerProblem answer={item} onLoaded={() => undefined} />
        </View>
      ) : (
        <Skeleton what={t("site:common.loading")} layout="detail" rows={6} />
      )}
    </Screen>
  );
}
