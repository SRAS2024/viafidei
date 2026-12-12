import { useEffect, useRef } from "react";

import type { ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { ItemDetail, ParishBody } from "@/api/types";
import { Screen } from "@/components";
import { useT } from "@/i18n";
import { removeMyParish, useParishChange } from "@/parish/manage";
import { MyParishCard } from "@/parish/MyParishCard";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useSettings } from "@/store/settings";

/**
 * My Parish → back arrow → "Do you want to change or remove this as your parish?" → Confirm
 * (1.2, owner): the parish as the website's parish card, with Choose another parish, Remove
 * as my parish and Open website in browser under its Directions and Parish page. It slides in
 * over the website (one page of the tab's own stack), so the back arrow, the iOS edge swipe,
 * Android's Back and VoiceOver's escape all return to the website as it was left.
 */
export default function ParishManageScreen() {
  const t = useT();
  const router = useNav();
  const parish = useSettings((s) => s.myParish);
  const headingRef = useRef<ViewRef>(null);
  const detail = useApiResource<ItemDetail<ParishBody>>(
    parish ? `/items/parish/${encodeURIComponent(parish.slug)}` : null,
    { keep: true },
  );
  // No parish to manage (removed elsewhere, or an old link): the tab's first page.
  useEffect(() => {
    if (!parish) router.dismissTo("/parish");
  }, [parish, router]);
  if (!parish) return null;
  const body = detail.data?.body ?? null;
  return (
    <Screen
      header="stack"
      title={parish.title}
      titleHidden
      headingRef={headingRef}
      testID="screen-parish-manage"
    >
      <MyParishCard
        parish={parish}
        body={body}
        websiteUrl={body?.website?.url ?? null}
        headingRef={headingRef}
        onOpenPage={() =>
          router.push(
            pathForItem({ type: "parish", slug: parish.slug, title: parish.title }) ?? "/parish",
          )
        }
        onChoose={() => {
          useParishChange.getState().begin(parish.id);
          router.dismissTo("/parish");
        }}
        // The parish goes; the page then has nothing to manage and returns to the chooser.
        onRemove={() => removeMyParish(t, parish)}
      />
    </Screen>
  );
}
