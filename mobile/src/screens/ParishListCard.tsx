import { Children, useState, type ReactNode, type Ref } from "react";
import { useWindowDimensions, View } from "react-native";

import type { ViewRef } from "@/a11y";
import type { ParishSummary } from "@/api/types";
import { Box, Card } from "@/components";
import { EvenHeight } from "@/components/Boxes";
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

/** Pure and tested: whether a box measured `width` wide in `room` may have been held to it. */
export function heldToRoom(width: number, room: number): boolean {
  return width >= room - 1.5;
}

/**
 * A card's room and its boxes' own widths, as measured (EvenBoxes): `widths` for `key` (the text
 * size, the words, how many boxes), measured in `measuredIn` (0 until the card's width is known).
 */
export type Measure = { room: number; key: string; widths: number[]; measuredIn: number };

const complete = (widths: readonly number[], count: number) =>
  widths.length === count && widths.every((w) => w > 0);

/**
 * Pure and tested: the card's room becomes `width`. The boxes' widths are kept (side by side or
 * not is decided again from them), unless one may have been held to a narrower room before and
 * the room has grown: then they are measured again.
 */
export function roomIs(m: Measure, width: number, count: number): Measure {
  if (Math.abs(m.room - width) < 0.5) return m;
  if (!complete(m.widths, count)) return { ...m, room: width };
  // Measured in the same layout pass as this room (its onLayout came after theirs).
  if (m.measuredIn <= 0) return { ...m, room: width, measuredIn: width };
  const held = m.widths.some((w) => heldToRoom(w, m.measuredIn));
  if (width > m.measuredIn + 0.5 && held) return { ...m, room: width, widths: [] };
  return { ...m, room: width };
}

/**
 * Pure and tested: box `i` measured `width` wide at its own width (for `key`); `count` boxes in
 * all.
 */
export function boxIs(m: Measure, key: string, i: number, width: number, count: number): Measure {
  if (i < 0 || i >= count) return m;
  const widths = m.key === key ? [...m.widths] : [];
  if (widths[i] === width && m.measuredIn === m.room) return m;
  widths[i] = width;
  return { ...m, key, widths, measuredIn: m.room };
}

/**
 * The tallest of a card's boxes as last drawn (EvenBoxes): box `i`, `h` tall. It is drawn at its
 * own height; the others are drawn at least `h` tall.
 */
export type Tallest = { i: number; h: number } | null;

/**
 * Pure and tested (1.5 round 6, tablet F11): box `i` was drawn `h` tall. The tallest box is never
 * held to a height, so its own height is always seen, smaller as well as larger (its icon moved
 * beside its words, its words on fewer lines); another box seen taller than it (more than its
 * height, which they are all given) is the tallest now.
 */
export function tallIs(was: Tallest, i: number, h: number): Tallest {
  if (!(h > 0)) return was;
  if (was === null) return { i, h };
  if (was.i === i) return Math.abs(was.h - h) < 0.5 ? was : { i, h };
  return h > was.h + 0.5 ? { i, h } : was;
}

/**
 * A card's boxes at one width (1.5 round 5, tablet F11): side by side, each as wide as the widest,
 * where they fit so; else one under another, each the card's width, so each has the most room to
 * keep its words on one line. On the 600 dp tablet the maps box was wrapped on two lines and
 * narrower than Set as my parish under it. Each box is measured at its own width first (`words`
 * says when to measure again), so the order and the stops stay as drawn.
 *
 * Round 5 repair: the card's width and the boxes' come in one layout pass on a device, and the
 * boxes' were thrown away with the old width (they were kept by it), so the card stayed in the
 * measuring row, its boxes at their own widths. Now their widths outlast a change of the card's
 * width, which only decides again; they are measured again only where one may have been held to a
 * narrower card. While measuring, each box is at most a point narrower than the card, so its
 * frame always changes from the stacked one, and its onLayout always comes.
 *
 * Round 6 (decided): and at one height. Where the maps words cannot keep to one line (fr, pl, it,
 * tl in the 184 dp card) they wrap onto two lines, centred under the pin; the box beside or under
 * it is drawn as tall (tallIs), side by side or one under another.
 */
function EvenBoxes({ words, children }: { words: string; children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  const boxes = Children.toArray(children);
  const count = boxes.length;
  const key = `${fontScale}|${words}|${count}`;
  const [m, setM] = useState<Measure>({ room: 0, key, widths: [], measuredIn: 0 });
  const [tall, setTall] = useState<{ count: number; tallest: Tallest }>({
    count,
    tallest: null,
  });
  const tallest = tall.count === count ? tall.tallest : null;
  const room = m.room;
  const widths = m.key === key ? m.widths : [];
  const measured = count > 1 && room > 0 && complete(widths, count);
  const side = measured && sideBySide(room, widths, site.actionsGap);
  return (
    <View
      testID="parish-card-boxes"
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        setM((was) => roomIs(was, w, count));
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
          // Always listened to (a view given onLayout afresh, its frame the same, is not told).
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (!measured && count > 1) setM((was) => boxIs(was, key, i, w, count));
          }}
          style={
            measured
              ? side
                ? { flex: 1 }
                : null
              : { maxWidth: count > 1 && room > 1 ? room - 1 : "100%", flexShrink: 1 }
          }
        >
          <EvenHeight.Provider
            value={{
              minHeight: count > 1 && tallest && tallest.i !== i ? tallest.h : undefined,
              tell: (h) =>
                setTall((was) => {
                  const from = was.count === count ? was.tallest : null;
                  const next = tallIs(from, i, h);
                  return next === from && was.count === count ? was : { count, tallest: next };
                }),
            }}
          >
            {box}
          </EvenHeight.Provider>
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
