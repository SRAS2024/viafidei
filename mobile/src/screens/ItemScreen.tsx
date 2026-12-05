import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { PrayAlongTarget } from "@/audio/engine";
import type {
  GuideBody,
  ItemBody as Body,
  ItemDetail,
  ParishBody,
  PrayerBody,
  RosarySet,
} from "@/api/types";
import {
  AnchorHeading,
  Button,
  ChipGroup,
  Focusable,
  ItemActions,
  ItemBody,
  ListRow,
  MentionProvider,
  Notice,
  PrayAlongPlayer,
  PrayerAccordions,
  PrayerView,
  Screen,
  SectionHeader,
  Skeleton,
  Text,
  useAnchors,
} from "@/components";
import { useT } from "@/i18n";
import { openExternal, pathForItem, SEGMENT_TYPES, TITLE_MAX } from "@/routes/links";
import { useSettings } from "@/store/settings";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/** "On this page": compact links that jump to a part of the page and put the cursor there. */
export function JumpLinks({ links }: { links: { id: string; title: string }[] }) {
  const t = useT();
  const anchors = useAnchors();
  const { colors } = useTheme();
  if (links.length < 2) return null;
  return (
    <View
      accessibilityRole="list"
      accessibilityLabel={t("item.onThisPage")}
      style={{ gap: space.hair }}
      testID="jump-links"
    >
      <Text variant="label" weight="strong" uppercase tone="faint" aria-hidden>
        {t("item.onThisPage")}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space.close }}>
        {links.map((l) => (
          <Focusable
            key={l.id}
            accessibilityRole="link"
            accessibilityLabel={l.title}
            accessibilityHint={t("item.jumpHint")}
            onPress={() => anchors.jumpTo(l.id)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text
              variant="note"
              tone="link"
              style={{ textDecorationLine: "underline", color: colors.link }}
            >
              {l.title}
            </Text>
          </Focusable>
        ))}
      </View>
    </View>
  );
}

function Mysteries({
  sets,
  todaySet,
  title,
}: {
  sets: RosarySet[];
  todaySet: string;
  title: string;
}) {
  const t = useT();
  const [key, setKey] = useState(todaySet);
  const set = sets.find((s) => s.key === key) ?? sets[0];
  if (!set) return null;
  return (
    <View style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.close }}>
      <AnchorHeading id="guide-mysteries" title={title} />
      <ChipGroup
        label={title}
        options={sets.map((s) => ({
          key: s.key,
          label: s.key === todaySet ? t("site:rosary.todayChip", { label: s.name }) : s.name,
        }))}
        value={set.key}
        onChange={setKey}
      />
      <Text variant="meta" tone="faint" accessibilityLiveRegion="polite">
        {t("rosary.prayedOn", { name: set.name, days: set.days })}
      </Text>
      {set.mysteries.map((m) => (
        <View
          key={m.number}
          accessible
          accessibilityLabel={[
            t("rosary.mystery", { n: m.number, name: m.name }),
            m.scripture,
            m.fruit ? t("rosary.fruit", { fruit: m.fruit }) : null,
          ]
            .filter(Boolean)
            .join(". ")}
          style={{ flexDirection: "row", gap: space.close }}
        >
          <Text variant="subsection" tone="accent" style={{ minWidth: 24, fontSize: 22 }}>
            {m.number}
          </Text>
          <View style={{ flex: 1 }}>
            <Text variant="cardTitle" style={{ fontSize: 21, lineHeight: 26 }}>
              {m.name}
            </Text>
            {m.scripture ? (
              <Text variant="meta" tone="faint">
                {m.scripture}
              </Text>
            ) : null}
            {m.fruit ? (
              <Text variant="meta" tone="soft">
                {t("rosary.fruit", { fruit: m.fruit })}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** The pray-along player for the page's own text (the app's one player). */
function PrayAlongSlot({ d }: { d: ItemDetail }) {
  const p = d.prayAlong;
  if (!p) return null;
  return (
    <View style={{ paddingHorizontal: space.gutter, paddingTop: space.related }}>
      <PrayAlongPlayer
        target={{ kind: p.kind as PrayAlongTarget["kind"], slug: p.slug, day: p.day, set: p.set }}
        title={d.title}
      />
    </View>
  );
}

function GuideView({ d }: { d: ItemDetail<GuideBody> }) {
  const t = useT();
  const b = d.body;
  const outline = b.outline ?? [];
  const mysteriesTitle =
    outline.find((o) => o.id === "guide-mysteries")?.title ?? t("rosary.mysteries");
  const links = [...outline];
  if (d.prayAlong) links.push({ id: "pray-along", title: t("prayAlong.heading") });
  return (
    <View>
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {b.eyebrow ? (
          <Text variant="label" weight="strong" uppercase tone="faint">
            {b.eyebrow}
          </Text>
        ) : null}
        {b.lede ? (
          <Text variant="lede" tone="soft">
            {b.lede}
          </Text>
        ) : null}
        {b.durationLabel || b.stepCount ? (
          <Text variant="meta" tone="faint">
            {[b.durationLabel, b.stepCount ? t("guide.steps", { count: b.stepCount }) : null]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        ) : null}
        <JumpLinks links={links} />
      </View>
      <ItemBody body={{ ...b, eyebrow: null, lede: null, prayers: [] }} />
      {b.rosary?.sets.length ? (
        <Mysteries sets={b.rosary.sets} todaySet={b.rosary.todaySet} title={mysteriesTitle} />
      ) : null}
      {b.prayers?.length ? (
        <PrayerAccordions
          prayers={b.prayers}
          heading={b.prayersHeading ?? t("item.prayers")}
          anchorId="guide-prayers"
        />
      ) : null}
      {d.prayAlong ? <PrayAlongSlot d={d} /> : null}
    </View>
  );
}

function ParishView({ d }: { d: ItemDetail<ParishBody> }) {
  const t = useT();
  const b = d.body;
  const myParish = useSettings((s) => s.myParish);
  const setMyParish = useSettings((s) => s.setMyParish);
  const pinned = myParish?.slug === d.slug;
  const maps =
    Platform.OS === "ios"
      ? (b.directions?.appleMapsUrl ?? b.directions?.googleMapsUrl)
      : (b.directions?.googleMapsUrl ?? b.directions?.appleMapsUrl);
  return (
    <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
      {b.nameOriginal ? (
        <Text variant="lede" lang={b.nameLang ?? undefined}>
          {b.nameOriginal}
        </Text>
      ) : null}
      {b.designationLabel ? (
        <Text variant="label" weight="strong" uppercase tone="faint">
          {b.designationLabel}
        </Text>
      ) : null}
      {b.addressLines?.length ? (
        <View
          accessible
          accessibilityLabel={`${t("parish.address")}: ${b.addressLines.join(", ")}`}
        >
          <Text variant="label" weight="strong" uppercase tone="faint">
            {t("parish.address")}
          </Text>
          <Text variant="body" lang={b.addressLang ?? undefined}>
            {b.addressLines.join("\n")}
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.tight }}>
        {maps ? (
          <Button
            label={t("parish.directions")}
            hint={t("parish.directionsHint")}
            onPress={() => openExternal(maps)}
            testID="directions"
          />
        ) : null}
        <Button
          variant="secondary"
          testID="pin-parish"
          label={pinned ? t("parish.unpin") : t("parish.pin")}
          hint={pinned ? undefined : t("parish.pinHint")}
          onPress={() =>
            setMyParish(
              pinned
                ? null
                : {
                    id: d.id,
                    slug: d.slug,
                    title: d.title,
                    designationLabel: b.designationLabel,
                    place: b.addressLines?.length
                      ? (b.addressLines[b.addressLines.length - 2] ?? null)
                      : null,
                    country: b.addressLines?.length
                      ? (b.addressLines[b.addressLines.length - 1] ?? null)
                      : null,
                    url: d.url,
                  },
            )
          }
        />
      </View>
      {pinned ? (
        <Text variant="meta" tone="faint" accessibilityLiveRegion="polite">
          {t("parish.pinned")}
        </Text>
      ) : null}
      {b.attribution ? (
        <Focusable
          accessibilityRole="link"
          accessibilityLabel={b.attribution.text}
          accessibilityHint={t("common.opensBrowser")}
          onPress={() => openExternal(b.attribution!.url)}
          style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
        >
          <Text variant="meta" tone="faint" style={{ textDecorationLine: "underline" }}>
            {b.attribution.text}
          </Text>
        </Focusable>
      ) : null}
    </View>
  );
}

/**
 * The one small link at the very end of a page to the sources it draws on, as on the
 * website: it says "Sources", and a screen reader hears "Sources for <title>, link", so it
 * makes sense out of context (the rotor's Links).
 */
export function SourcesLink({ id, title }: { id: string; title: string }) {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  if (!/^[a-z0-9]{8,64}$/i.test(id)) return null;
  const name = title.trim().slice(0, TITLE_MAX);
  return (
    <Focusable
      testID="sources-link"
      accessibilityRole="link"
      accessibilityLabel={t("site:sources.linkLabel", { title: name })}
      onPress={() =>
        router.push(
          `/sources/for/${encodeURIComponent(id)}${name ? `?title=${encodeURIComponent(name)}` : ""}`,
        )
      }
      style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
    >
      <Text
        variant="meta"
        tone="link"
        style={{ textDecorationLine: "underline", color: colors.link }}
      >
        {t("site:sources.link")}
      </Text>
    </Focusable>
  );
}

const NO_SUBTITLE = new Set(["prayer", "saint", "parish"]);

/**
 * Any item page (/prayers/<slug>, /saints/<slug>, …), mirroring the website's page of that
 * type. Sections that hold two types (/our-lady, /liturgy-history) try each in turn.
 */
export function ItemScreen({ segment }: { segment: keyof typeof SEGMENT_TYPES }) {
  const t = useT();
  const router = useRouter();
  const { slug, title: passedTitle } = useLocalSearchParams<{ slug: string; title?: string }>();
  const types = SEGMENT_TYPES[segment];
  const [typeIndex, setTypeIndex] = useState(0);
  const type = types[Math.min(typeIndex, types.length - 1)];
  const item = useApiResource<ItemDetail>(
    slug ? `/items/${type}/${encodeURIComponent(slug)}` : null,
    { keep: true, query: type === "guide" ? { weekday: new Date().getDay() } : undefined },
  );

  const tryNext =
    item.status === "error" && item.error?.code === "not_found" && typeIndex + 1 < types.length;
  if (tryNext) setTypeIndex(typeIndex + 1);

  const d = item.data;
  // Never an unnamed heading: the page's own title, else the one the list handed over,
  // else what is happening (loading, or why there is nothing to show).
  const handed = typeof passedTitle === "string" ? passedTitle.trim().slice(0, TITLE_MAX) : "";
  const failure = item.status === "error" && item.error && !tryNext ? item.error.code : null;
  const title =
    d?.title ||
    handed ||
    (failure === "offline"
      ? t("offline.title")
      : failure === "not_found"
        ? t("notFound.title")
        : failure === "withdrawn"
          ? t("error.withdrawn")
          : failure
            ? t("error.title")
            : t("site:common.loading"));
  const titlePending = !d?.title && !handed && !failure;
  const body = (d?.body ?? {}) as Body;
  const showSubtitle = d && d.subtitle && !NO_SUBTITLE.has(d.type) && !body.eyebrow && !body.lede;
  return (
    <Screen
      header="stack"
      title={title}
      titlePending={titlePending}
      testID={`screen-item-${segment}`}
    >
      {item.status === "loading" ? (
        <Skeleton what={t("site:common.loading")} layout="detail" rows={8} />
      ) : null}
      {item.status === "error" && item.error ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone={item.error.code === "offline" ? "offline" : "error"}
            text={
              item.error.code === "offline"
                ? t("offline.nothingSaved")
                : item.error.code === "not_found"
                  ? t("notFound.body")
                  : item.error.code === "withdrawn"
                    ? t("error.withdrawn")
                    : t("error.generic")
            }
            action={
              item.error.code === "not_found" || item.error.code === "withdrawn" ? undefined : (
                <Button variant="secondary" label={t("error.retry")} onPress={item.reload} />
              )
            }
          />
        </View>
      ) : null}
      {d ? (
        <MentionProvider prayers={(d.body as Body).prayers ?? (d.body as PrayerBody).namedPrayers}>
          {item.offline ? (
            <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
              <Notice tone="offline" text={t("offline.showingSaved")} />
            </View>
          ) : null}
          {showSubtitle ? (
            <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
              <Text variant="lede" tone="soft">
                {d.subtitle}
              </Text>
            </View>
          ) : null}
          {d.language?.machineTranslated && d.type !== "prayer" ? (
            <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
              <Text variant="meta" tone="faint" testID="page-machine-flag">
                {t("item.machineTranslated")}
              </Text>
            </View>
          ) : null}
          {d.type === "prayer" && (d.body as PrayerBody).prayer ? (
            <View style={{ paddingHorizontal: space.gutter }}>
              <PrayerView prayer={(d.body as PrayerBody).prayer} testID="prayer-text" />
            </View>
          ) : d.type === "guide" ? (
            <GuideView d={d as ItemDetail<GuideBody>} />
          ) : d.type === "parish" ? (
            <ParishView d={d as ItemDetail<ParishBody>} />
          ) : (
            <ItemBody body={body} />
          )}
          {d.type !== "guide" && d.type !== "parish" && d.prayAlong && d.type !== "prayer" ? (
            <PrayAlongSlot d={d} />
          ) : null}
          {d.type === "prayer" && d.prayAlong ? <PrayAlongSlot d={d} /> : null}
          {body.guide ? (
            <View style={{ paddingTop: space.wide }}>
              <ListRow
                title={body.guide.title}
                detail={t("item.stepByStep")}
                onPress={() => router.push(`/guides/${encodeURIComponent(body.guide!.slug)}`)}
              />
            </View>
          ) : null}
          {d.related?.length ? (
            <View style={{ paddingTop: space.wide }}>
              <SectionHeader title={t("item.related")} />
              {d.related.map((r) => {
                const p = pathForItem(r);
                return (
                  <ListRow
                    key={`${r.type}:${r.slug}`}
                    title={r.title}
                    onPress={p ? () => router.push(p) : undefined}
                  />
                );
              })}
            </View>
          ) : null}
          <View style={{ padding: space.gutter, paddingTop: space.wide, gap: space.close }}>
            <ItemActions
              item={{ id: d.id, type: d.type, slug: d.slug, title: d.title, subtitle: d.subtitle }}
              url={d.share?.url ?? d.url}
              path={`/${segment}/${d.slug}`}
            />
            {d.credit ? (
              <Focusable
                accessibilityRole={d.credit.url ? "link" : "text"}
                accessibilityLabel={d.credit.text}
                accessibilityHint={d.credit.url ? t("common.opensBrowser") : undefined}
                disabled={!d.credit.url}
                onPress={() => openExternal(d.credit?.url)}
                style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
              >
                <Text variant="meta" tone="faint">
                  {d.credit.text}
                </Text>
              </Focusable>
            ) : null}
            <SourcesLink id={d.id} title={d.title} />
          </View>
        </MentionProvider>
      ) : null}
    </Screen>
  );
}
