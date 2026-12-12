import { useMemo } from "react";

import { useT } from "@/i18n";
import { cardKey, FavoriteCard } from "@/mycontent/cards";
import { savedSaints } from "@/mycontent/saved";
import { SavedPage } from "@/mycontent/SavedParts";
import { useFavorites } from "@/store/favorites";

/**
 * Saved › Saints (1.3, T1): the saints the member saved, with Our Lady's titles and apparitions,
 * the Doctors of the Church and the popes (the menu's Saints group), newest first, each as the
 * website's favorites card (it opens the page; Remove asks first).
 */
export default function SavedSaints() {
  const t = useT();
  const favorites = useFavorites((s) => s.items);
  const saints = useMemo(() => savedSaints(favorites), [favorites]);
  return (
    <SavedPage
      title={t("saved.saints")}
      testID="screen-saved-saints"
      items={saints}
      idOf={cardKey}
      card={(f) => <FavoriteCard f={f} />}
      empty={{ text: t("saved.empty.saints"), testID: "saints-empty" }}
    />
  );
}
