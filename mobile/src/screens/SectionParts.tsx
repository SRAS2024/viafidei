/**
 * The parts every list page shares (1.2): the website's opening (PageHero) in its words, its
 * filter (FilterChips), the notices over a list, pull to refresh and the list's end ("2 of 31",
 * Show more). Used by the section lists (/explore/<section>) and the parishes page.
 */
import { useEffect, useRef, useState } from "react";
import { Keyboard, Platform, RefreshControl, useWindowDimensions, View } from "react-native";

import { focusAfterSheet, useVoiceFor, type ViewRef } from "@/a11y";
import type { HistoryEvent, ItemSummary, SectionKey } from "@/api/types";
import {
  Accordion,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Focusable,
  Icon,
  ListRow,
  Notice,
  PageHero,
  Sheet,
  Skeleton,
  Text,
} from "@/components";
import { haptics } from "@/feedback/haptics";
import { type MessageKey, type Translate, useT } from "@/i18n";
import { contentLang, filterWords, historyLinkWords, historyWords } from "@/i18n/content";
import { formatNumber } from "@/i18n/format";
import { comma } from "@/i18n/typography";
import { openExternal, pathForItem, routeForIncoming } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { OPEN_ACTION, sectionCardLines, sectionHero } from "@/screens/sections";
import { useTheme } from "@/theme";
import { site, siteRadius, space } from "@/theme/tokens";

/**
 * Filter chips in the reader's language: the website's own word where its dictionaries have
 * one, else the app's (the API names the other sections' filters in English).
 */
export function filterLabel(
  t: Translate,
  section: SectionKey,
  key: string,
  fallback: string,
): string {
  const candidates: MessageKey[] =
    section === "our-lady"
      ? [`site:ourLady.filter.${key}`]
      : section === "prayers"
        ? [`site:prayers.category.${key}`]
        : section === "history"
          ? [`site:history.theme.${key}`]
          : [];
  for (const k of candidates) {
    const v = t(k);
    if (v !== k.slice(5)) return v;
  }
  return filterWords(t, section, key, fallback);
}

/** The website's "show all" chip key (FilterChips resetKey). */
export const ALL = "__all__";
/** The website folds more than three filters into one Filter control (FilterChips collapseAfter). */
const COLLAPSE_AFTER = 3;

export type FilterOption = { key: string; label: string; count?: number };

/**
 * The website's filter (FilterChips), centred under the page's opening: "All" first (unless
 * the section always filters), one choice at a time; choosing the chosen one again keeps it.
 * Up to three filters show as chips; more fold into one Filter control that opens the choices
 * in a sheet.
 */
export function FilterControl({
  label,
  filters,
  value,
  allowAll,
  allLabel,
  onChange,
  fill = false,
}: {
  label: string;
  filters: FilterOption[];
  value: string | null;
  allowAll: boolean;
  /** The website's word for "All" on this page. */
  allLabel?: string;
  onChange: (key: string | null) => void;
  /** The folded control fills its line (the parishes page's phone row, with Use my location). */
  fill?: boolean;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const trigger = useRef<ViewRef>(null);
  if (!filters.length) return null;
  const options: FilterOption[] = allowAll
    ? [{ key: ALL, label: allLabel ?? t("site:ourLady.filter.all") }, ...filters]
    : filters;
  const chosen = value ?? (allowAll ? ALL : null);
  const pick = (k: string) => onChange(k === ALL ? null : k);
  if (filters.length <= COLLAPSE_AFTER) {
    return (
      <ChipGroup label={label} options={options} value={chosen} onChange={pick} align="center" />
    );
  }
  const active = options.find((o) => o.key === chosen) ?? null;
  const filtered = active !== null && active.key !== ALL;
  const figure = (n: number) => formatNumber(n, t.locale);
  const spokenOption = (o: FilterOption) =>
    o.count != null ? `${o.label}${comma(t.locale)}${figure(o.count)}` : o.label;
  const spokenChoice = active ? spokenOption(active) : t("list.filter");
  // The sheet closes back onto the control, which says what is chosen.
  const close = () => {
    setOpen(false);
    focusAfterSheet(trigger);
  };
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", flexGrow: fill ? 1 : 0 }}>
      <Focusable
        ref={trigger}
        testID="filter-trigger"
        accessibilityRole="button"
        // The website's label may already end with its colon ("…by theme:").
        accessibilityLabel={t("explore.fact", {
          label: label.replace(/[\s:：]+$/u, ""),
          value: spokenChoice,
        })}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        // The website's chip (.vf-chip): the control edge, 3 pt corners; blue once filtered.
        style={({ pressed }) => ({
          minHeight: minTarget,
          flexGrow: fill ? 1 : 0,
          flexShrink: 1,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: space.tight,
          paddingHorizontal: 14,
          paddingVertical: 6,
          borderRadius: siteRadius.control,
          borderWidth: 1,
          borderColor: filtered ? (colors.accentEdge ?? colors.accent) : colors.ruleControl,
          backgroundColor: filtered
            ? colors.accent
            : pressed
              ? colors.surfacePressed
              : "transparent",
        })}
      >
        <Text
          variant="chip"
          weight="medium"
          tone={filtered ? "onAccent" : "soft"}
          // With large text a long choice takes two lines beside its arrow.
          style={{ textAlign: "center", flexShrink: 1 }}
        >
          {filtered && active
            ? active.count != null
              ? `${active.label} ${figure(active.count)}`
              : active.label
            : t("list.filter")}
        </Text>
        <Icon
          name="chevronDown"
          size={Math.round(16 * Math.min(fontScale, 2))}
          color={filtered ? colors.onAccent : colors.ink}
        />
      </Focusable>
      <Sheet visible={open} title={label} onClose={close} testID="filter-sheet">
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {options.map((o) => (
            <ListRow
              key={o.key}
              testID={`filter-${o.key}`}
              title={o.label}
              value={o.count != null ? figure(o.count) : undefined}
              role="radio"
              selected={o.key === chosen}
              onPress={() => {
                pick(o.key);
                close();
              }}
            />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

/**
 * Pure and tested: the name of pull to refresh, on iOS only. iOS names the spinner itself; on
 * Android the label becomes the description of the page-wide view that holds the list, so
 * TalkBack would stop on the whole page ("Pull to refresh") before its content.
 */
export function refreshLabel(text: string, os: string = Platform.OS): string | undefined {
  return os === "ios" ? text : undefined;
}

/**
 * Pull to refresh on a list (DESIGN-1.1 §4): the light tick when it triggers; the spinner
 * stays until the list has its answer (at most ten seconds).
 */
export function usePullToRefresh(items: unknown, error: unknown, reload: () => void) {
  const t = useT();
  const { colors } = useTheme();
  const [pending, setPending] = useState<{ items: unknown } | null>(null);
  const refreshing = pending !== null && pending.items === items && !error;
  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setPending(null), 10_000);
    return () => clearTimeout(id);
  }, [pending]);
  return (
    <RefreshControl
      refreshing={refreshing}
      tintColor={colors.accent}
      colors={[colors.accent]}
      accessibilityLabel={refreshLabel(t("today.refresh"))}
      onRefresh={() => {
        haptics.light();
        setPending({ items });
        reload();
      }}
    />
  );
}

/** The end of a list: how many are shown of how many, then Show more across the column. */
export function MoreFooter({
  hasMore,
  loadingMore,
  moreFailed,
  onMore,
  shown,
  total,
}: {
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed: boolean;
  onMore: () => void;
  shown: number;
  total: number;
}) {
  const t = useT();
  if (!total) return null;
  return (
    <View style={{ padding: space.gutter, paddingTop: site.heroBottom, gap: space.close }}>
      <Text variant="meta" tone="faint" testID="list-count" style={{ textAlign: "center" }}>
        {t("list.shownOf", {
          shown: formatNumber(shown, t.locale),
          total: formatNumber(total, t.locale),
        })}
      </Text>
      {moreFailed ? <Notice tone="error" live text={t("list.moreFailed")} /> : null}
      {hasMore ? (
        <Button
          variant="secondary"
          label={t("list.showMore")}
          busy={loadingMore}
          onPress={onMore}
          testID="show-more"
        />
      ) : null}
    </View>
  );
}

/** The opening of a section's page in the website's words, and its heading for the screen reader. */
export function useSectionHero(section: SectionKey) {
  const t = useT();
  const heroRef = useRef<ViewRef>(null);
  const words = sectionHero(section);
  const title = t(words.title);
  return {
    heroRef,
    title,
    hero: (
      <PageHero
        eyebrow={words.eyebrow ? t(words.eyebrow) : null}
        title={title}
        subtitle={words.subtitle ? t(words.subtitle) : null}
        headingRef={heroRef}
        testID="section-hero"
      />
    ),
  };
}

export function ListNotices({
  status,
  error,
  offline,
  count,
  title,
  cards,
  reload,
}: {
  status: string;
  error: { code: string } | null | undefined;
  offline: boolean;
  count: number;
  title: string;
  cards: boolean;
  reload: () => void;
}) {
  const t = useT();
  return (
    <>
      {offline && count ? (
        <View style={{ padding: space.gutter }}>
          <Notice tone="offline" text={t("offline.showingSaved")} />
        </View>
      ) : null}
      {status === "loading" ? (
        <Skeleton what={title} layout={cards ? "cards" : "list"} rows={8} testID="list-skeleton" />
      ) : null}
      {status === "error" && error ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone={error.code === "offline" ? "offline" : "error"}
            text={error.code === "offline" ? t("offline.nothingSaved") : t("error.generic")}
            action={<Button variant="secondary" label={t("error.retry")} onPress={reload} />}
          />
        </View>
      ) : null}
      {status === "ready" && !count ? (
        <EmptyState text={t("list.empty")} testID="list-empty" />
      ) : null}
    </>
  );
}

/**
 * One event of the Church's history: a row that opens in place (the website's timeline). The
 * events themselves are written in English only; their date, kind and era are said in the
 * reader's language, and so are the links that are the website's own words.
 */
export function HistoryRow({ e }: { e: HistoryEvent }) {
  const t = useT();
  const { minTarget } = useTheme();
  const voice = useVoiceFor();
  const router = useNav();
  const said = historyWords(t, e);
  const facts = [said.date, said.kind, e.location, said.era].filter(Boolean).join(" · ");
  // The document has its own link ("Read the document: …"): the API's second one to the same
  // page is left out.
  const links = (e.links ?? []).filter((l) => l.url !== e.document?.url);
  const open = (url: string, external: boolean) => {
    if (external) {
      openExternal(url);
      return;
    }
    const route = routeForIncoming(url);
    if (route !== "/") router.push(route as never);
  };
  return (
    <Accordion
      look="row"
      title={t("explore.fact", { label: said.date, value: e.title })}
      lang="en"
      testID={`event-${e.slug}`}
    >
      <View style={{ gap: space.tight }}>
        <Text variant="meta" tone="faint">
          {facts}
        </Text>
        {e.context ? (
          <Text variant="body" lang="en">
            {e.context}
          </Text>
        ) : null}
        {e.significance ? (
          <Text variant="body" tone="soft" lang="en">
            {e.significance}
          </Text>
        ) : null}
        {e.excerpt ? (
          <Text variant="note" lang="en">
            {e.excerpt}
          </Text>
        ) : null}
        {e.document ? (
          <Focusable
            accessibilityRole="link"
            accessibilityLabel={t("history.readDocument", { title: e.title })}
            onPress={() => open(e.document!.url, false)}
            style={{ minHeight: minTarget, justifyContent: "center" }}
          >
            <Text variant="note" tone="link" style={{ textDecorationLine: "underline" }}>
              {t("history.readDocument", { title: e.title })}
            </Text>
          </Focusable>
        ) : null}
        {links.map((l) => {
          const name = historyLinkWords(t, l);
          return (
            <Focusable
              key={l.url}
              accessibilityRole="link"
              accessibilityLabel={name.text}
              accessibilityLanguage={voice(name.lang)}
              accessibilityHint={l.external ? t("common.opensBrowser") : undefined}
              onPress={() => open(l.url, l.external)}
              style={{ minHeight: minTarget, justifyContent: "center" }}
            >
              <Text
                variant="note"
                tone="link"
                lang={name.lang}
                style={{ textDecorationLine: "underline" }}
              >
                {name.text}
              </Text>
            </Focusable>
          );
        })}
      </View>
    </Accordion>
  );
}

/**
 * A card of a section's list, as the website's list page builds its ContentCard: the lines
 * under the title are the website's for that section (sectionCardLines), not the API's
 * subtitle passed through.
 */
export function SectionCard({
  item,
  section,
  fill,
}: {
  item: ItemSummary;
  section: SectionKey;
  fill?: boolean;
}) {
  const t = useT();
  const router = useNav();
  return (
    <Card
      title={item.title}
      meta={sectionCardLines(section, item, t)}
      excerpt={item.excerpt}
      lang={contentLang(t.locale, item)}
      action={OPEN_ACTION.has(section) ? t("site:common.open") : undefined}
      onPress={() => {
        const p = pathForItem(item);
        if (p) router.push(p);
      }}
      fill={fill}
      testID={`card-${item.type}-${item.slug}`}
    />
  );
}
