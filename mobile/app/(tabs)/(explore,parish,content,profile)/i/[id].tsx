import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { View } from "react-native";

import { ApiError } from "@/api/errors";
import { useApiResource } from "@/api/hooks";
import type { ItemDetail } from "@/api/types";
import { AnswerProblem, Screen, Skeleton } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { failureTitle } from "@/screens/ItemScreen";
import { space } from "@/theme/tokens";

const NO_PAGE = new ApiError("not_found", 404);

/**
 * The stable link https://etviafidei.com/i/<id>: resolves the id, then opens the item's page in
 * place of this one, once the person is here (they may have chosen another tab meanwhile). An
 * item of a kind the app has no page for is a page that is not found.
 */
export default function StableLink() {
  const t = useT();
  const router = useNav();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useApiResource<ItemDetail>(id ? `/items/by-id/${encodeURIComponent(id)}` : null, {
    keep: true,
  });
  const path = item.data ? pathForItem(item.data) : null;
  useFocusEffect(
    useCallback(() => {
      if (path) router.replace(path);
    }, [path, router]),
  );
  const failure = item.error ?? (item.data && !path ? NO_PAGE : null);
  return (
    <Screen
      header="stack"
      align="start"
      title={t(failure ? failureTitle(failure.code) : "site:common.loading")}
      titlePending={!failure}
    >
      {failure ? (
        <View style={{ padding: space.gutter }}>
          {/* Once it is here, the item's own page takes this one's place. */}
          <AnswerProblem answer={{ ...item, error: failure }} onLoaded={() => undefined} />
        </View>
      ) : (
        <Skeleton what={t("site:common.loading")} layout="detail" rows={6} />
      )}
    </Screen>
  );
}
