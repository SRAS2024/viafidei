import { Children, useState, type ReactNode, type Ref } from "react";
import { useWindowDimensions, View } from "react-native";

import type { ViewRef } from "@/a11y";
import type { ParishSummary } from "@/api/types";
import { Box, Card } from "@/components";
import { useT } from "@/i18n";
import { SetParishBox } from "@/parish/ParishDetailExtras";
import { openExternal, pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { parishCardLines, parishDirectionsUrl, parishMapsSearchUrl } from "@/screens/parishes";
import { useSettings } from "@/store/settings";
import { site } from "@/theme/tokens";

/**
 * Pure and tested (1.5 round 5, tablet F11): whether boxes `natural` wide (each at its own width,
 * its words on one line where they fit) stand side by side in `room`, each as wide as the widest,
 * `gap` apart; else they stand one under another, each the whole width.
 */
export function sideBySide(room: number, natural: readonly number[], gap: number): boolean {
  if (room <= 0 || natural.length < 2 || natural.some((w) => !(w > 0))) return false;
  return Math.max(...natural) * natural.length + gap * (natural.length - 1) <= room + 0.5;
}

/**
 * A card's boxes at one width (1.5 round 5, tablet F11): side by side, each as wide as the widest,
 * where they fit so; else one under another, each the card's width, so each has the most room to
 * keep its words on one line. On the 600 dp tablet the maps box was wrapped on two lines and
 * narrower than Set as my parish under it. Each box is measured at its own width first (`words`
 * says when to measure again), so the order and the stops stay as drawn.
 */
function EvenBoxes({ words, children }: { words: string; children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  const boxes = Children.toArray(children);
  const [room, setRoom] = useState(0);
  const key = `${room}|${fontScale}|${words}|${boxes.length}`;
  const [natural, setNatural] = useState<{ key: string; widths: number[] }>({ key, widths: [] });
  const widths = natural.key === key ? natural.widths : [];
  const measured = boxes.length > 1 && widths.filter((w) => w > 0).length === boxes.length;
  const side = measured && sideBySide(room, widths, site.actionsGap);
  const note = (i: number, width: number) =>
    setNatural((was) => {
      const next = was.key === key ? [...was.widths] : [];
      if (next[i] === width) return was;
      next[i] = width;
      return { key, widths: next };
    });
  return (
    <View
      testID="parish-card-boxes"
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        setRoom((v) => (Math.abs(v - w) < 0.5 ? v : w));
      }}
      style={
        measured
          ? { flexDirection: side ? "row" : "column", gap: site.actionsGap }
          : { flexDirection: "row", flexWrap: "wrap", gap: site.actionsGap }
      }
    >
      {boxes.map((box, i) => (
        <View
          key={i}
          testID={`parish-card-box-${i}`}
          onLayout={measured ? undefined : (e) => note(i, e.nativeEvent.layout.width)}
          style={measured ? (side ? { flex: 1 } : null) : { maxWidth: "100%", flexShrink: 1 }}
        >
          {box}
        </View>
      ))}
    </View>
  );
}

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
  const pinned = useSettings((s) => s.myParish?.id === p.id || s.myParish?.slug === p.slug);
  const mapsWords = directions ? t("parish.directions") : search ? t("parishes.mapsSearch") : "";
  const setWords = pinned ? t("tabs.myParish") : t("box.setParish");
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
        <EvenBoxes words={`${mapsWords}|${setWords}`}>
          {directions ? (
            <Box
              icon="pin"
              label={t("parish.directions")}
              spokenLabel={t("parishes.directionsTo", { name: p.title })}
              hint={t("parish.directionsHint")}
              onPress={() => openExternal(directions)}
              oneLine
              testID={`directions-${p.slug}`}
            />
          ) : search ? (
            <Box
              icon="pin"
              label={t("parishes.mapsSearch")}
              spokenLabel={t("parishes.mapsSearchFor", { name: p.title })}
              hint={t("parishes.mapsSearchHint")}
              onPress={() => openExternal(search)}
              oneLine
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
        </EvenBoxes>
      }
    />
  );
}
