import { useRouter } from "expo-router";
import { View } from "react-native";

import { spoken } from "@/a11y";
import type { BodySection, Disclosure, Fact, ItemBody as Body, PrayerText } from "@/api/types";
import { useT } from "@/i18n";
import { openExternal, pathForItem } from "@/routes/links";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { Accordion } from "./Accordion";
import { PrayAlongPlayer } from "./PrayAlongPlayer";
import { AnchorHeading } from "./anchors";
import { Blocks } from "./Blocks";
import { Button } from "./Button";
import { Focusable } from "./Focusable";
import { PrayerView } from "./PrayerView";
import { Text } from "./Text";

/** A fact row: "Feast day, November 28" (one stop); a fact with links offers each link. */
export function Facts({ facts }: { facts: Fact[] }) {
  const router = useRouter();
  const { colors } = useTheme();
  if (!facts.length) return null;
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.rule }} testID="facts">
      {facts.map((f, i) => (
        <View
          key={i}
          style={{
            paddingVertical: space.close,
            borderBottomWidth: 1,
            borderBottomColor: colors.rule,
            gap: space.hair,
          }}
        >
          <View accessible accessibilityLabel={spoken(`${f.label}: ${f.value}`)}>
            <Text variant="label" weight="strong" uppercase tone="faint">
              {f.label}
            </Text>
            <Text variant="note" lang={f.valueLang}>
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
      ))}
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
  return (
    <View>
      <Accordion title={title} testID={`day-${d.eyebrow ?? d.title}`}>
        <View style={{ gap: space.close }}>
          {intention ? (
            <>
              <Text
                variant="label"
                weight="strong"
                uppercase
                tone="faint"
                accessibilityRole="header"
              >
                {t("novena.intention")}
              </Text>
              <Text variant="body">{intention}</Text>
              <Text
                variant="label"
                weight="strong"
                uppercase
                tone="faint"
                accessibilityRole="header"
              >
                {t("novena.prayersOfDay")}
              </Text>
            </>
          ) : null}
          <Blocks blocks={d.body} />
          {d.prayAlong ? (
            <PrayAlongPlayer
              heading={false}
              testID={`pray-along-day-${d.prayAlong.day ?? ""}`}
              target={{ kind: "novena", slug: d.prayAlong.slug, day: d.prayAlong.day }}
              title={title}
            />
          ) : null}
        </View>
      </Accordion>
      {d.authorizedTextUrl ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.tight }}>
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
        </View>
      ) : null}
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
            <View key={i} accessible accessibilityLabel={`${p.label}: ${p.value}`}>
              <Text variant="label" weight="strong" uppercase tone="faint">
                {p.label}
              </Text>
              <Text variant="body">{p.value}</Text>
            </View>
          ))}
        </View>
      );
    case "disclosures":
      return (
        <View style={{ marginHorizontal: -space.gutter }}>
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
      <View>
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
        {body.eyebrow ? (
          <Text variant="label" weight="strong" uppercase tone="faint">
            {body.eyebrow}
          </Text>
        ) : null}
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
