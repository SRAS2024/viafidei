import { View } from "react-native";

import { spoken } from "@/a11y";
import type { BodySection, Disclosure, Fact, ItemBody as Body, PrayerText } from "@/api/types";
import { useT } from "@/i18n";
import { openExternal, pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { inRows, useTheme, useWindowClass } from "@/theme";
import { space } from "@/theme/tokens";
import { Accordion } from "./Accordion";
import { PrayAlongPlayer } from "./PrayAlongPlayer";
import { AnchorHeading } from "./anchors";
import { Blocks } from "./Blocks";
import { Button } from "./Button";
import { Eyebrow, FieldLabel } from "./Eyebrow";
import { Focusable } from "./Focusable";
import { PrayerView } from "./PrayerView";
import { Text } from "./Text";

/** A fact row: "Feast day, November 28" (one stop); a fact with links offers each link. */
export function Facts({ facts }: { facts: Fact[] }) {
  const router = useNav();
  const { colors } = useTheme();
  const { windowClass, multiColumn } = useWindowClass();
  if (!facts.length) return null;
  // On an expanded window the facts (feast, patronage, dates) stand two to a row, name over
  // value, still read row by row in their order (DESIGN-1.1 §4.6).
  const grid = windowClass === "expanded" && multiColumn && facts.length > 1;
  const fact = (f: Fact, i: number) => (
    <View key={i} style={{ gap: space.hair, flex: grid ? 1 : undefined }} testID={`fact-${i}`}>
      <View accessible accessibilityLabel={spoken(`${f.label}: ${f.value}`)} style={{ gap: 2 }}>
        <FieldLabel tone="faint" hidden={false}>
          {f.label}
        </FieldLabel>
        <Text variant="factValue" lang={f.valueLang}>
          {f.value}
        </Text>
      </View>
      {f.links?.map((l, li) => {
        const path = l.type && l.slug ? pathForItem({ type: l.type, slug: l.slug }) : null;
        if (!path) return null;
        return (
          <Focusable
            key={li}
            accessibilityRole="link"
            accessibilityLabel={l.title}
            onPress={() => router.push(path)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text variant="note" tone="link" style={{ textDecorationLine: "underline" }}>
              {l.title}
            </Text>
          </Focusable>
        );
      })}
    </View>
  );
  // The website's facts on a phone: one ruled block, each name (Inter 500, 14, faint) over
  // its value (Cormorant 19), a little air between facts.
  return (
    <View
      style={{
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.rule,
        paddingVertical: space.close,
        gap: space.close,
      }}
      testID="facts"
    >
      {grid
        ? inRows(facts, 2).map((row, r) => (
            <View
              key={r}
              testID={`facts-row-${r}`}
              style={{ flexDirection: "row", gap: space.wide }}
            >
              {row.map((f, i) => fact(f, r * 2 + i))}
              {row.length === 1 ? <View style={{ flex: 1 }} aria-hidden /> : null}
            </View>
          ))
        : facts.map(fact)}
    </View>
  );
}

function ListContent({ items, ordered }: { items: string[]; ordered?: boolean }) {
  return (
    <View style={{ gap: space.tight }}>
      {items.map((it, i) => (
        <View
          key={i}
          accessible
          accessibilityLabel={it}
          style={{ flexDirection: "row", gap: space.tight }}
        >
          <Text variant="body" tone="faint" style={{ minWidth: ordered ? 26 : 14 }}>
            {ordered ? `${i + 1}.` : "•"}
          </Text>
          <Text variant="body" style={{ flex: 1 }}>
            {it}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A novena day (item 17): the day's intention set apart from its prayers, the authorized text linked. */
function DayDisclosure({ d, intentions }: { d: Disclosure; intentions: boolean }) {
  const t = useT();
  const title = [d.eyebrow, d.title].filter(Boolean).join(": ");
  const intention = d.intention ?? (intentions ? d.title : null);
  // The website's novena day: a card with "Day 1" over the day's title and the authorized
  // text linked inside the card, under the title, open or closed.
  const authorized = d.authorizedTextUrl ? (
    <Focusable
      accessibilityRole="link"
      accessibilityLabel={t("novena.authorizedText", { day: d.eyebrow ?? d.title })}
      accessibilityHint={t("common.opensBrowser")}
      onPress={() => openExternal(d.authorizedTextUrl)}
      style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
    >
      <Text variant="meta" tone="link" style={{ textDecorationLine: "underline" }}>
        {t("novena.authorizedTextShort")}
      </Text>
    </Focusable>
  ) : null;
  return (
    <View>
      <Accordion
        title={d.eyebrow ? d.title : title}
        eyebrow={d.eyebrow || null}
        footer={authorized}
        testID={`day-${d.eyebrow ?? d.title}`}
      >
        <View style={{ gap: space.close }}>
          {/* As on the website, the day's pray-along is at its top once it is open: it prays
              this day alone. */}
          {d.prayAlong ? (
            <PrayAlongPlayer
              heading={false}
              testID={`pray-along-day-${d.prayAlong.day ?? ""}`}
              target={{ kind: "novena", slug: d.prayAlong.slug, day: d.prayAlong.day }}
              title={title}
            />
          ) : null}
          {intention ? (
            <>
              <Eyebrow accessibilityRole="header">{t("novena.intention")}</Eyebrow>
              <Text variant="body">{intention}</Text>
              <Eyebrow accessibilityRole="header">{t("novena.prayersOfDay")}</Eyebrow>
            </>
          ) : null}
          <Blocks blocks={d.body} />
        </View>
      </Accordion>
    </View>
  );
}

export function SectionBody({ section }: { section: BodySection }) {
  const t = useT();
  const c = section.content;
  switch (c.kind) {
    case "blocks":
      return <Blocks blocks={c.blocks} />;
    case "list":
      return <ListContent items={c.items} ordered={c.ordered} />;
    case "pairs":
      return (
        <View style={{ gap: space.close }}>
          {c.pairs.map((p, i) => (
            <View
              key={i}
              accessible
              accessibilityLabel={`${p.label}: ${p.value}`}
              style={{ gap: 2 }}
            >
              <FieldLabel tone="faint" hidden={false}>
                {p.label}
              </FieldLabel>
              <Text variant="body">{p.value}</Text>
            </View>
          ))}
        </View>
      );
    case "disclosures":
      return (
        <View style={{ gap: space.close }}>
          {c.items.map((d, i) => (
            <DayDisclosure key={i} d={d} intentions={Boolean(c.dayTitlesAreIntentions)} />
          ))}
        </View>
      );
    case "steps":
      return (
        <View style={{ gap: space.wide }}>
          {c.steps.map((s) => (
            <View key={s.order} style={{ gap: space.tight }} testID={`step-${s.order}`}>
              <View
                accessible
                accessibilityRole="header"
                accessibilityLabel={`${t("site:steps.step", { n: s.order })} ${s.title}`}
                style={{ flexDirection: "row", gap: space.close, alignItems: "baseline" }}
              >
                <Text variant="subsection" tone="accent" style={{ minWidth: 28 }}>
                  {s.order}
                </Text>
                <Text variant="subsection" style={{ flex: 1, fontSize: 22, lineHeight: 28 }}>
                  {s.title}
                </Text>
              </View>
              <Blocks blocks={s.body} />
            </View>
          ))}
        </View>
      );
    default:
      return null;
  }
}

/** Each prayer of the page as an accordion (the website's "Prayers of this guide"). */
export function PrayerAccordions({
  prayers,
  heading,
  anchorId = "guide-prayers",
}: {
  prayers: PrayerText[];
  heading: string;
  anchorId?: string;
}) {
  if (!prayers.length) return null;
  return (
    <View style={{ gap: space.close, paddingTop: space.related }}>
      <View style={{ paddingHorizontal: space.gutter }}>
        <AnchorHeading id={anchorId} title={heading} />
      </View>
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {prayers.map((p) => (
          <Accordion key={p.slug} title={p.title} testID={`prayer-${p.slug}`}>
            <PrayerView prayer={p} />
          </Accordion>
        ))}
      </View>
    </View>
  );
}

/**
 * The shared body of §5: eyebrow, lede, facts, then each section in the website's order.
 * `skip` leaves out sections a screen draws itself.
 */
export function ItemBody({ body, skip = [] }: { body: Body; skip?: string[] }) {
  const t = useT();
  const sections = (body.sections ?? []).filter((s) => !skip.includes(s.id));
  return (
    <View>
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {body.eyebrow ? <Eyebrow>{body.eyebrow}</Eyebrow> : null}
        {body.lede ? (
          <Text variant="lede" tone="soft">
            {body.lede}
          </Text>
        ) : null}
        {body.facts?.length ? <Facts facts={body.facts} /> : null}
      </View>
      {sections.map((s) => (
        <View
          key={s.id}
          style={{ paddingHorizontal: space.gutter, paddingTop: space.wide, gap: space.close }}
        >
          {s.heading ? <AnchorHeading id={s.id} title={s.heading} lang={s.headingLang} /> : null}
          <SectionBody section={s} />
        </View>
      ))}
      {body.fullTextUrl ? (
        <View style={{ padding: space.gutter, flexDirection: "row" }}>
          <Button
            variant="secondary"
            label={t("item.fullText")}
            hint={t("common.opensBrowser")}
            onPress={() => openExternal(body.fullTextUrl)}
          />
        </View>
      ) : null}
      {body.prayers?.length ? (
        <PrayerAccordions
          prayers={body.prayers}
          heading={body.prayersHeading ?? t("item.prayers")}
        />
      ) : null}
    </View>
  );
}
