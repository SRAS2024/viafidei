import type { Ref } from "react";

import type { ViewRef } from "@/a11y";
import type { ParishSummary } from "@/api/types";
import { Box, BoxRow, Card } from "@/components";
import { useT } from "@/i18n";
import { SetParishBox } from "@/parish/ParishDetailExtras";
import { openExternal, pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { parishCardLines, parishDirectionsUrl, parishMapsSearchUrl } from "@/screens/parishes";

/**
 * A parish in the directory, as the website's ParishCard "list": its name (the card's link
 * to its page), the kind of church, how far it is once the reader has located themselves,
 * where it is, then the card's boxes: the website's maps button with its pin (Get directions
 * to its point, or Look it up in Maps for a listing without one) and the app's Set as my
 * parish (E7). The parishes page and a search of the parishes both draw it.
 */
export function ParishListCard({
  ref,
  p,
  miles,
  fill,
}: {
  /** The card's link, for the screen reader to be put on it. */
  ref?: Ref<ViewRef>;
  p: ParishSummary;
  miles: boolean;
  fill: boolean;
}) {
  const t = useT();
  const router = useNav();
  const { kind, distance, address } = parishCardLines(p, t, miles);
  const directions = parishDirectionsUrl(p.location);
  const search = directions ? null : parishMapsSearchUrl(p);
  return (
    <Card
      ref={ref}
      title={p.title}
      // As the website's ParishCard: the kind is always printed ("Parish" under "St. Mary
      // Parish"), and the address is a block of its own that is never cut.
      subtitle={kind ?? undefined}
      keepSubtitle
      meta={[distance]}
      address={address}
      onPress={() =>
        router.push(
          pathForItem({ type: "parish", slug: p.slug, title: p.title }) ?? `/parishes/${p.slug}`,
        )
      }
      fill={fill}
      testID={`parish-card-${p.slug}`}
      trailing={
        <BoxRow>
          {directions ? (
            <Box
              icon="pin"
              label={t("parish.directions")}
              spokenLabel={t("parishes.directionsTo", { name: p.title })}
              hint={t("parish.directionsHint")}
              onPress={() => openExternal(directions)}
              testID={`directions-${p.slug}`}
            />
          ) : search ? (
            <Box
              icon="pin"
              label={t("parishes.mapsSearch")}
              spokenLabel={t("parishes.mapsSearchFor", { name: p.title })}
              hint={t("parishes.mapsSearchHint")}
              onPress={() => openExternal(search)}
              testID={`maps-search-${p.slug}`}
            />
          ) : null}
          {/* E7: the app's own box on the card, after the website's. */}
          <SetParishBox
            named
            parish={{
              id: p.id,
              slug: p.slug,
              title: p.title,
              designationLabel: p.designationLabel,
              place: p.place ?? null,
              country: p.country ?? null,
              url: p.url,
            }}
          />
        </BoxRow>
      }
    />
  );
}
