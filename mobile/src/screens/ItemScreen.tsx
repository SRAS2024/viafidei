import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce, focusScreenReaderOn, useVoiceFor, type ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { PrayAlongTarget } from "@/audio/engine";
import type {
  ApiErrorCode,
  GuideBody,
  ItemBody as Body,
  ItemDetail,
  ParishBody,
  PrayerBody,
  RosarySet,
} from "@/api/types";
import {
  AnchorHeading,
  AnswerProblem,
  Button,
  ButtonRow,
  ChipGroup,
  type DailyTarget,
  DetailHeader,
  Eyebrow,
  Facts,
  Focusable,
  FootActions,
  ItemActions,
  ItemBody,
  ListRow,
  MentionProvider,
  Notice,
  PrayAlongPlayer,
  PrayerAccordions,
  PrayerView,
  pressedLook,
  SavedCopy,
  Screen,
  Skeleton,
  Text,
  useAnchors,
} from "@/components";
import { useCopyShown } from "@/components/LoadProblem";
import { counted, type MessageKey, useT } from "@/i18n";
import {
  headingWords,
  lineWords,
  mysteryWords,
  pageLang,
  partLang,
  phraseWords,
  prayersHeadingWords,
  rosaryDaysSentence,
  rosarySetName,
  type Said,
} from "@/i18n/content";
import { comma } from "@/i18n/typography";
import { ParishDetailExtras } from "@/parish/ParishDetailExtras";
import { openExternal, pathForItem, SEGMENT_TYPES, TITLE_MAX } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { CHAPLET_PATH, isDailyItemType, ROSARY_PATH } from "@/reminders/model";
import { byIdPath, followMove, knownIdOf } from "@/offline/moves";
import { SlowAnswer } from "@/offline/SlowAnswer";
import { groupLabelKind } from "@/sacraments/received";
import { SacramentBox } from "@/sacraments/SacramentBox";
import { noteWithdrawn } from "@/screens/myParish";
import { matchSacrament, sectionForItem } from "@/screens/sections";
import { useMysteries } from "@/screens/useMysteries";
import { withdrawnReason } from "@/screens/withdrawn";
import { useFavorites } from "@/store/favorites";
import { useSettings } from "@/store/settings";
import { prayerPageOf, usePrayedHere } from "@/streak/usePrayedHere";
import { useTheme } from "@/theme";
import { site, space } from "@/theme/tokens";

/** "On this page": compact links that jump to a part of the page and put the cursor there. */
export function JumpLinks({ links }: { links: { id: string; title: string; lang?: string }[] }) {
  const t = useT();
  const anchors = useAnchors();
  const { colors, minTarget } = useTheme();
  const voice = useVoiceFor();
  if (links.length < 2) return null;
  return (
    <View
      accessibilityRole="list"
      accessibilityLabel={t("item.onThisPage")}
      style={{ gap: space.hair }}
      testID="jump-links"
    >
      <Eyebrow hidden>{t("item.onThisPage")}</Eyebrow>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space.close }}>
        {links.map((l) => (
          <Focusable
            key={l.id}
            accessibilityRole="link"
            accessibilityLabel={l.title}
            accessibilityLanguage={voice(l.lang)}
            accessibilityHint={t("item.jumpHint")}
            onPress={() => anchors.jumpTo(l.id)}
            // A whole target each way, even for a short word ("Tips").
            style={{
              minHeight: minTarget,
              minWidth: minTarget,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              variant="note"
              tone="link"
              lang={l.lang}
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

/** Pure and tested: the name of an item's page that could not be opened; why is said under it. */
export function failureTitle(code: ApiErrorCode): MessageKey {
  if (code === "offline") return "offline.title";
  return code === "not_found" ? "notFound.title" : "error.title";
}

function Mysteries({
  sets,
  todaySet,
  lang,
  title,
  guide,
}: {
  sets: RosarySet[];
  todaySet: string;
  /** The language the guide says its mysteries are in (English on every page, for now). */
  lang?: string;
  title: string;
  /** The guide's own title and pray-along: the set on show is prayed, as on the website. */
  guide: { title: string; prayAlong?: ItemDetail["prayAlong"]; path: string };
}) {
  const t = useT();
  const voice = useVoiceFor();
  const { set, target, todays, choose } = useMysteries(sets, todaySet, guide.prayAlong);
  if (!set) return null;
  return (
    <View style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.close }}>
      <AnchorHeading id="guide-mysteries" title={title} />
      {target ? (
        // The website's button beside the mysteries' heading, praying the set on show;
        // choosing another set re-targets it. The "Pray along" jump link lands on it.
        <PrayAlongPlayer
          heading={false}
          anchorId="pray-along"
          target={target}
          title={`${guide.title}${comma(t.locale)}${rosarySetName(t, set)}`}
          path={guide.path}
        />
      ) : null}
      <ChipGroup
        label={title}
        // Right under their heading the sets are not named again (1.5 round 4); after the Pray
        // along box between them, their name comes again as the screen reader reaches them.
        labelShown={!target}
        options={sets.map((s) => {
          const label = rosarySetName(t, s);
          return {
            key: s.key,
            label: s.key === todays ? t("site:rosary.todayChip", { label }) : label,
          };
        })}
        value={set.key}
        onChange={(k) => {
          choose(k);
          const chosen = sets.find((s) => s.key === k);
          if (chosen) announce(rosaryDaysSentence(t, chosen));
        }}
      />
      <Text variant="meta" tone="faint">
        {rosaryDaysSentence(t, set)}
      </Text>
      {set.mysteries.map((m) => {
        const said = mysteryWords(t, set, m, lang);
        return (
          <View
            key={m.number}
            accessible
            accessibilityLabel={[
              t("rosary.mystery", { n: m.number, name: said.name.text }),
              said.scripture?.text,
              said.fruit,
            ]
              .filter(Boolean)
              .join(". ")}
            accessibilityLanguage={voice(said.name.lang)}
            style={{ flexDirection: "row", gap: space.close }}
          >
            <Text variant="subsection" tone="accent" style={{ minWidth: 24, fontSize: 22 }}>
              {m.number}
            </Text>
            <View style={{ flex: 1 }}>
              <Text
                variant="cardTitle"
                lang={said.name.lang}
                style={{ fontSize: 21, lineHeight: 26 }}
              >
                {said.name.text}
              </Text>
              {said.scripture ? (
                <Text variant="meta" tone="faint" lang={said.scripture.lang}>
                  {said.scripture.text}
                </Text>
              ) : null}
              {said.fruit ? (
                <Text variant="meta" tone="soft">
                  {said.fruit}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** The page's own pray-along target, as the API names it. */
function prayAlongOf(d: ItemDetail): PrayAlongTarget | null {
  const p = d.prayAlong;
  return p
    ? { kind: p.kind as PrayAlongTarget["kind"], slug: p.slug, day: p.day, set: p.set }
    : null;
}

/**
 * Pure and tested: what Pray this daily adds from this page, if it is one to pray each day: a
 * prayer, a novena or a devotion (its reminder opens this page), the Rosary or the Chaplet.
 */
export function dailyTargetFor(
  d: Pick<ItemDetail, "type" | "slug" | "title"> & { id?: string },
  path: string,
): DailyTarget | null {
  if (path === ROSARY_PATH) return { kind: "rosary" };
  if (path === CHAPLET_PATH) return { kind: "chaplet" };
  if (isDailyItemType(d.type)) {
    return {
      kind: "prayer",
      type: d.type,
      slug: d.slug,
      title: d.title,
      ...(d.id ? { id: d.id } : null),
    };
  }
  return null;
}

/** Pure and tested: a guide's line under its title ("6 steps · About 20 minutes"). */
export function guideMeta(
  b: Pick<GuideBody, "stepCount" | "durationLabel">,
  t: ReturnType<typeof useT>,
): string {
  const length = b.durationLabel;
  return [
    b.stepCount ? counted(t, "guide.steps", b.stepCount) : null,
    // The API words the length in English ("About 20 minutes").
    length ? phraseWords(t, length) || length : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Pure and tested: a guide's links under its title ("On this page"), the pray-along's included.
 * Each is named as the part it leads to is headed; the API's outline names most in English.
 */
export function guideLinks(
  d: Pick<ItemDetail<GuideBody>, "body" | "prayAlong">,
  t: ReturnType<typeof useT>,
): { id: string; title: string; lang?: string }[] {
  const b = d.body;
  const links: { id: string; title: string; lang?: string }[] = (b.outline ?? []).map((o) => {
    const said: Said =
      o.id === "guide-prayers"
        ? { text: prayersHeadingWords(t, b.prayersHeading ?? o.title) }
        : headingWords(t, { id: o.id, heading: o.title, lang: headingLangOf(b, o.id) });
    return { id: o.id, title: said.text, ...(said.lang ? { lang: said.lang } : null) };
  });
  const rosary = Boolean(b.rosary?.sets.length);
  const prays = rosary
    ? Boolean(d.prayAlong || b.rosary?.sets.some((s) => s.prayAlong))
    : Boolean(d.prayAlong);
  if (prays && !links.some((l) => l.id === "pray-along")) {
    links.push({ id: "pray-along", title: t("prayAlong.heading") });
  }
  return links;
}

/** The language the API says a part's heading is in (its outline does not say). */
function headingLangOf(b: GuideBody, id: string): string | undefined {
  return (b.sections ?? []).find((s) => s.id === id)?.headingLang;
}

/** A guide's page under its header: its sections, the Rosary's mysteries, its prayers. */
function GuideView({ d, path }: { d: ItemDetail<GuideBody>; path: string }) {
  const t = useT();
  const b = d.body;
  const outlined = (b.outline ?? []).find((o) => o.id === "guide-mysteries")?.title;
  const mysteriesTitle = outlined
    ? headingWords(t, { id: "guide-mysteries", heading: outlined }).text
    : t("rosary.mysteries");
  return (
    <View>
      <ItemBody
        body={{ ...b, eyebrow: null, lede: null, prayers: [] }}
        lang={pageLang(t.locale, d)}
      />
      {b.rosary?.sets.length ? (
        <Mysteries
          sets={b.rosary.sets}
          todaySet={b.rosary.todaySet}
          lang={b.rosary.lang}
          title={mysteriesTitle}
          guide={{ title: d.title, prayAlong: d.prayAlong, path }}
        />
      ) : null}
      {b.prayers?.length ? (
        <PrayerAccordions
          prayers={b.prayers}
          heading={prayersHeadingWords(t, b.prayersHeading)}
          anchorId="guide-prayers"
        />
      ) : null}
    </View>
  );
}

/**
 * One quiet credit line at the foot of an item page (1.3 X1): a licence or copyright notice
 * that must stand on the page itself. A line with an address opens it in the browser. A line
 * in another language than the app's (a source's English credit) is spoken in its own voice.
 */
function CreditLine({
  text,
  url,
  lang,
  licenseUrl,
  licenseName,
}: {
  text: string;
  url: string | null | undefined;
  lang?: string;
  licenseUrl?: string | null;
  licenseName?: string | null;
}) {
  const t = useT();
  const { minTarget } = useTheme();
  const voice = useVoiceFor();
  const words = (
    <Text variant="meta" tone="faint" lang={lang}>
      {text}
    </Text>
  );
  const box = { minHeight: minTarget, justifyContent: "center", alignSelf: "flex-start" } as const;
  // A line with an address is a link; one without is plain text, never a button that cannot be
  // pressed (VoiceOver said "dimmed" after the ICEL line, as if something were switched off).
  const line = url ? (
    <Focusable
      testID="credit-line"
      accessibilityRole="link"
      accessibilityLabel={text}
      accessibilityHint={t("common.opensBrowser")}
      accessibilityLanguage={voice(lang)}
      onPress={() => openExternal(url)}
      style={box}
    >
      {words}
    </Focusable>
  ) : (
    <View
      testID="credit-line"
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
      accessibilityLanguage={voice(lang)}
      style={box}
    >
      {words}
    </View>
  );
  if (!licenseUrl || !licenseName) return line;
  // CC BY-SA asks for the licence itself to be one tap away (as the website links its name).
  return (
    <View>
      {line}
      <Focusable
        testID="credit-licence"
        accessibilityRole="link"
        accessibilityLabel={t("site:sources.licence", { licence: licenseName })}
        accessibilityHint={t("common.opensBrowser")}
        onPress={() => openExternal(licenseUrl)}
        style={box}
      >
        <Text variant="meta" tone="faint" style={{ textDecorationLine: "underline" }}>
          {t("site:sources.licence", { licence: licenseName })}
        </Text>
      </Focusable>
    </View>
  );
}

/** Pure and tested: a Creative Commons licence's short name from its address ("CC BY-SA 4.0"). */
export function licenceNameFrom(url: string | null | undefined): string | null {
  const m = /creativecommons\.org\/(licenses|publicdomain)\/([a-z-]+)\/(\d+\.\d+)/i.exec(url ?? "");
  if (!m) return null;
  if (m[1]!.toLowerCase() === "publicdomain")
    return m[2]!.toLowerCase() === "zero" ? `CC0 ${m[3]}` : null;
  return `CC ${m[2]!.toUpperCase()} ${m[3]}`;
}

/**
 * Pure and tested: the credit lines of an item page: its credit (the provider's own words, in
 * English), then its notices (each in the language it says), each once.
 */
export function creditLines(d: {
  credit?: { text: string; url?: string; license?: string; licenseUrl?: string } | null;
  notices?: { text: string; url: string | null; licenseUrl?: string | null; lang?: string }[];
}): {
  text: string;
  url: string | null;
  lang?: string;
  licenseUrl: string | null;
  licenseName: string | null;
}[] {
  const all = [
    ...(d.credit?.text
      ? [
          {
            text: d.credit.text,
            url: d.credit.url ?? null,
            lang: "en",
            licenseUrl: d.credit.licenseUrl ?? null,
            licenseName: d.credit.license ?? licenceNameFrom(d.credit.licenseUrl),
          },
        ]
      : []),
    ...(Array.isArray(d.notices)
      ? d.notices.map((n) => ({
          text: n?.text,
          url: n?.url ?? null,
          lang: n?.lang,
          licenseUrl: n?.licenseUrl ?? null,
          licenseName: licenceNameFrom(n?.licenseUrl),
        }))
      : []),
  ];
  const seen = new Set<string>();
  return all.filter((l) => {
    const text = typeof l?.text === "string" ? l.text.trim() : "";
    if (!text || seen.has(text)) return false;
    seen.add(text);
    return true;
  });
}

const NO_SUBTITLE = new Set(["prayer", "saint", "parish"]);

/**
 * Any item page (/prayers/<slug>, /saints/<slug>, …), mirroring the website's page of that
 * type. Sections that hold two types (/our-lady, /liturgy-history) try each in turn.
 */
export function ItemScreen({ segment }: { segment: keyof typeof SEGMENT_TYPES }) {
  const t = useT();
  const router = useNav();
  const voice = useVoiceFor();
  const { minTarget } = useTheme();
  const { slug, title: passedTitle } = useLocalSearchParams<{ slug: string; title?: string }>();
  const headingRef = useRef<ViewRef>(null);
  const types = SEGMENT_TYPES[segment];
  const [typeIndex, setTypeIndex] = useState(0);
  const type = types[Math.min(typeIndex, types.length - 1)];
  // 1.5: a slug that the website no longer knows, with no move to follow: the item is asked for
  // by the id the phone keeps of it (its Saved entry, a reminder, My parish, its saved page).
  const [sought, setSought] = useState<{
    slug: string;
    known: { id: string; type: string } | null;
  } | null>(null);
  const known = sought && sought.slug === slug ? sought.known : null;
  const byId = known?.id ?? null;
  // The type the item was kept as: what the phone keeps of it is found under that one.
  const keptType = known?.type ?? type;
  const item = useApiResource<ItemDetail>(
    slug ? (byId ? byIdPath(byId) : `/items/${type}/${encodeURIComponent(slug)}`) : null,
    { keep: true },
  );

  const notFound = item.status === "error" && item.error?.code === "not_found";
  const tryNext = !byId && notFound && typeIndex + 1 < types.length;
  if (tryNext) setTypeIndex(typeIndex + 1);
  // Until the phone has looked for an id, "Page not found" is not said: it may yet be found.
  const lostSlug = notFound && !tryNext && slug && sought?.slug !== slug ? slug : null;
  useEffect(() => {
    if (!lostSlug) return undefined;
    let live = true;
    void knownIdOf(types, lostSlug).then(
      (found) => live && setSought({ slug: lostSlug, known: found }),
      () => live && setSought({ slug: lostSlug, known: null }),
    );
    return () => {
      live = false;
    };
  }, [lostSlug, types]);
  const seeking = lostSlug !== null;
  const copyShown = useCopyShown(item.copy);

  const d = item.data;
  // Never an unnamed heading: the page's own title, else the one the list handed over,
  // else what is happening (loading, or why there is nothing to show).
  const handed = typeof passedTitle === "string" ? passedTitle.trim().slice(0, TITLE_MAX) : "";

  // The item answered from another slug, or as another kind (a 308 the app followed: an old
  // slug, a merged duplicate, an item filed under another kind with its slug kept, a parish
  // whose place another took): what the phone keeps follows it, and a parish that now has
  // another name says so. The name it had here is read on the render that first sees the move,
  // before the phone's copies follow (React's "storing information from previous renders").
  const movedFrom =
    d && slug && d.slug && (d.slug !== slug || (d.type && d.type !== keptType)) ? slug : null;
  const [moved, setMoved] = useState<{ from: string; note: string | null } | null>(null);
  if (movedFrom && d && moved?.from !== movedFrom) {
    const mine = useSettings.getState().myParish;
    const before =
      handed ||
      useFavorites.getState().items.find((f) => f.type === d.type && f.slug === movedFrom)?.title ||
      (d.type === "parish" && mine?.slug === movedFrom ? mine.title : "");
    setMoved({
      from: movedFrom,
      note:
        d.type === "parish" && before && before !== d.title
          ? t("parish.moved", { old: before, new: d.title })
          : null,
    });
  }
  const movedNote = moved && moved.from === movedFrom ? moved.note : null;
  useEffect(() => {
    if (!movedFrom || !d) return;
    // What the phone keeps follows: Saved, My parish, the reminders that pray it, its download.
    const to = { id: d.id, type: d.type, slug: d.slug, title: d.title, subtitle: d.subtitle };
    followMove({ type: keptType, slug: movedFrom }, to, d);
  }, [movedFrom, d, keptType]);

  // Withdrawn (410): a favorite stays, marked; My parish becomes the Parish tab's notice.
  const withdrawn = item.status === "error" && item.error?.code === "withdrawn" ? item.error : null;
  const withdrawnKey = withdrawn && slug ? `${type}:${slug}` : null;
  const [mineWhenWithdrawn, setMineWhenWithdrawn] = useState<{
    key: string;
    mine: boolean;
    name: string | null;
  } | null>(null);
  if (withdrawnKey && mineWhenWithdrawn?.key !== withdrawnKey) {
    const mine = useSettings.getState().myParish;
    const isMine = type === "parish" && mine?.slug === slug;
    setMineWhenWithdrawn({ key: withdrawnKey, mine: isMine, name: isMine ? mine.title : null });
  }
  const wasMine = Boolean(
    withdrawnKey && mineWhenWithdrawn?.key === withdrawnKey && mineWhenWithdrawn.mine,
  );
  useEffect(() => {
    if (withdrawn && slug) noteWithdrawn(keptType, slug, withdrawn.reason ?? null);
  }, [withdrawn, slug, keptType]);
  const keptTitle = useFavorites(
    (s) => s.items.find((x) => x.type === type && x.slug === (slug ?? ""))?.title ?? null,
  );
  const isFavorite = keptTitle !== null;
  const removeFavorite = useFavorites((s) => s.remove);
  const failure =
    item.status === "error" && item.error && !tryNext && !seeking ? item.error.code : null;
  const title =
    d?.title ||
    handed ||
    keptTitle ||
    (mineWhenWithdrawn?.key === withdrawnKey ? mineWhenWithdrawn?.name : null) ||
    (failure ? t(failureTitle(failure)) : t("site:common.loading"));
  const titlePending = !d?.title && !handed && !keptTitle && !failure;
  const body = (d?.body ?? {}) as Body;
  // The page's own words are in English where the website has not translated them. Its parts may
  // name their own (1.5: a half-translated page): ItemBody reads each part in its language.
  const lang = pageLang(t.locale, d);
  const showSubtitle = d && d.subtitle && !NO_SUBTITLE.has(d.type) && !body.eyebrow && !body.lede;
  const path = `/${segment}/${d?.slug ?? slug ?? ""}`;
  // 1.4: a prayer kept open long enough to pray it counts for the prayer streak, in silence.
  usePrayedHere(d ? prayerPageOf(d, path, `/${segment}/${slug ?? ""}`) : null);
  const guide = d?.type === "guide" ? (d as ItemDetail<GuideBody>) : null;
  const parish = d?.type === "parish" ? (d as ItemDetail<ParishBody>) : null;
  const rosary = Boolean(guide?.body.rosary?.sets.length);
  const ownPrayAlong = d && !rosary ? prayAlongOf(d) : null;
  // 1.5: each of the seven sacraments' pages adds the sacrament to the member's own instead of
  // saving the page.
  const sacrament =
    d && segment === "sacraments" && d.type === "sacrament"
      ? matchSacrament(d.slug, d.title)
      : null;
  const entry = d
    ? { id: d.id, type: d.type, slug: d.slug, title: d.title, subtitle: d.subtitle }
    : null;
  // The website's header: label, title, subtitle; then facts, the row of boxes, the lede.
  const eyebrow = d && d.type !== "prayer" && d.type !== "parish" ? (body.eyebrow ?? null) : null;
  const subtitle = parish
    ? (parish.body.designationLabel ?? null)
    : showSubtitle
      ? d?.subtitle
        ? lineWords(t, d.subtitle, d.slug) || null
        : null
      : null;
  const notices = d ? (
    <>
      <SavedCopy answer={item} testID="item-offline" />
      {movedNote ? <Notice live holdForPrayer text={movedNote} testID="item-moved" /> : null}
    </>
  ) : null;
  return (
    <Screen
      header="explore"
      searchSection={sectionForItem(segment, d?.type ?? type)}
      align="start"
      title={title}
      titlePending={titlePending}
      titleHidden
      headingRef={headingRef}
      testID={`screen-item-${segment}`}
      reading
    >
      <DetailHeader
        eyebrow={eyebrow}
        // r4 sac (Pixel F11): a sacrament's group in one kind with its kin.
        eyebrowKind={d?.type === "sacrament" ? groupLabelKind(t) : undefined}
        title={title}
        titleLang={d ? lang : undefined}
        subtitle={subtitle}
        subtitleLang={subtitle === d?.subtitle ? lang : undefined}
        headingRef={headingRef}
        testID="item-header"
      >
        {d && (item.copy || movedNote) ? (
          <View
            style={copyShown || movedNote ? { marginTop: space.close, gap: space.close } : null}
          >
            {notices}
          </View>
        ) : null}
        {parish ? (
          <View style={{ marginTop: space.close }}>
            <ParishDetailExtras d={parish} url={d?.share?.url ?? d?.url} path={path} />
          </View>
        ) : d && entry ? (
          <>
            {guide && guideMeta(guide.body, t) ? (
              <Text variant="meta" tone="faint" style={{ marginTop: space.tight }}>
                {guideMeta(guide.body, t)}
              </Text>
            ) : null}
            {!guide && body.facts?.length ? (
              <View style={{ marginTop: space.close }}>
                <Facts facts={body.facts} />
              </View>
            ) : null}
            <View style={{ marginTop: site.actionsTop }}>
              <ItemActions
                item={entry}
                url={d.share?.url ?? d.url}
                path={path}
                save={sacrament ? <SacramentBox sacrament={sacrament} /> : undefined}
                prayAlong={
                  ownPrayAlong
                    ? {
                        target: ownPrayAlong,
                        title: d.title,
                        anchorId: guide ? "pray-along" : undefined,
                      }
                    : null
                }
              />
            </View>
            {d.type !== "prayer" && body.lede ? (
              <Text
                variant="lede"
                tone="soft"
                lang={partLang(t.locale, body.ledeLang, lang)}
                style={{ marginTop: space.gutter }}
              >
                {body.lede}
              </Text>
            ) : null}
            {d.language?.machineTranslated && d.type !== "prayer" ? (
              <Text
                variant="meta"
                tone="faint"
                testID="page-machine-flag"
                style={{ marginTop: space.tight }}
              >
                {t("item.machineTranslated")}
              </Text>
            ) : null}
            {guide ? (
              <View style={{ marginTop: space.close }}>
                <JumpLinks links={guideLinks(guide, t)} />
              </View>
            ) : null}
          </>
        ) : null}
      </DetailHeader>
      {/* Round 7: still waiting for the first answer after a while, online: Via Fidei is slow. */}
      {(item.status === "loading" || seeking) && !d ? <SlowAnswer /> : null}
      {item.status === "loading" || seeking ? (
        <Skeleton
          what={titlePending ? undefined : title}
          layout={segment === "prayers" ? "prayer" : "detail"}
          rows={8}
        />
      ) : null}
      {item.status === "error" && item.error && !withdrawn && !seeking ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <AnswerProblem answer={item} />
        </View>
      ) : null}
      {withdrawn ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Notice
            live
            // Round 8, lane quiet: it comes with the page's answer, which may come late: never
            // said over a prayer.
            holdForPrayer
            testID="item-withdrawn"
            text={
              type === "parish"
                ? [t("parish.withdrawn.page"), withdrawnReason(t, withdrawn.reason)]
                    .filter(Boolean)
                    .join(" ")
                : t("error.withdrawn")
            }
            action={
              wasMine || isFavorite ? (
                <ButtonRow>
                  {wasMine ? (
                    <Button
                      variant="secondary"
                      label={t("parish.withdrawn.choose")}
                      hint={t("parish.withdrawn.chooseHint")}
                      testID="item-withdrawn-choose"
                      onPress={() => router.navigate("/parish?choose=1")}
                    />
                  ) : null}
                  {isFavorite && slug ? (
                    <Button
                      variant="secondary"
                      label={t("favorites.removeFromFavorites")}
                      testID="item-withdrawn-remove"
                      onPress={() => {
                        removeFavorite(type, slug);
                        // There is nothing more to remove here: the button goes.
                        focusScreenReaderOn(headingRef, 250);
                        announce(t("favorites.removed", { title: keptTitle || handed || title }));
                      }}
                    />
                  ) : null}
                </ButtonRow>
              ) : undefined
            }
          />
        </View>
      ) : null}
      {d ? (
        <MentionProvider prayers={(d.body as Body).prayers ?? (d.body as PrayerBody).namedPrayers}>
          {d.type === "prayer" && (d.body as PrayerBody).prayer ? (
            <View style={{ paddingHorizontal: space.gutter }}>
              <PrayerView prayer={(d.body as PrayerBody).prayer} testID="prayer-text" />
            </View>
          ) : guide ? (
            <GuideView d={guide} path={path} />
          ) : parish ? null : (
            <ItemBody body={{ ...body, eyebrow: null, lede: null, facts: [] }} lang={lang} />
          )}
          {body.guide ? (
            <View style={{ paddingTop: space.wide }}>
              <ListRow
                title={body.guide.title}
                lang={lang}
                detail={t("item.stepByStep")}
                onPress={() => router.push(`/guides/${encodeURIComponent(body.guide!.slug)}`)}
              />
            </View>
          ) : null}
          {d.related?.length ? (
            // The website's related links (RelatedContentLinks): a subheading, then a plain
            // list of links in the reading column, each one stop for the screen reader.
            <View
              style={{ paddingHorizontal: space.gutter, paddingTop: space.related }}
              testID="item-related"
            >
              <AnchorHeading id="related" title={t("item.related")} />
              <View accessibilityRole="list" style={{ marginTop: space.tight }}>
                {d.related.map((r) => {
                  const p = pathForItem(r);
                  return p ? (
                    <Focusable
                      key={`${r.type}:${r.slug}`}
                      accessibilityRole="link"
                      accessibilityLabel={r.title}
                      accessibilityLanguage={voice(lang)}
                      onPress={() => router.push(p)}
                      testID={`related-${r.type}-${r.slug}`}
                      style={({ pressed }) => [
                        { minHeight: minTarget, justifyContent: "center", alignSelf: "flex-start" },
                        pressedLook(pressed, true),
                      ]}
                    >
                      <Text
                        variant="body"
                        tone="link"
                        lang={lang}
                        style={{ textDecorationLine: "underline" }}
                      >
                        {r.title}
                      </Text>
                    </Focusable>
                  ) : (
                    <View
                      key={`${r.type}:${r.slug}`}
                      style={{ minHeight: minTarget, justifyContent: "center" }}
                    >
                      <Text variant="body" lang={lang}>
                        {r.title}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
          <View style={{ padding: space.gutter, paddingTop: space.wide, gap: space.close }}>
            {entry ? <FootActions item={entry} daily={dailyTargetFor(d, path)} /> : null}
            {creditLines(d).map((l) => (
              <CreditLine
                key={l.text}
                text={l.text}
                url={l.url}
                lang={l.lang}
                licenseUrl={l.licenseUrl}
                licenseName={l.licenseName}
              />
            ))}
          </View>
        </MentionProvider>
      ) : null}
    </Screen>
  );
}
