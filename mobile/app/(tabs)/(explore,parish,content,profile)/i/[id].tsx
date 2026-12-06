import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { ItemDetail } from "@/api/types";
import { Button, Notice, Screen, Skeleton } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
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
    <Screen header="stack" align="start" title={t("site:common.loading")}>
      {item.status === "error" ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone="error"
            text={item.error?.code === "not_found" ? t("notFound.body") : t("error.generic")}
            action={<Button variant="secondary" label={t("error.retry")} onPress={item.reload} />}
          />
        </View>
      ) : (
        <Skeleton what={t("site:common.loading")} layout="detail" rows={6} />
      )}
    </Screen>
  );
}
