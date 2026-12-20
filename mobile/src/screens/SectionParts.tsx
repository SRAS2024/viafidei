/**
 * The parts every list page shares (1.2): the website's opening (PageHero) in its words, its
 * filter (FilterChips), the notices over a list, pull to refresh and the list's end ("2 of 31",
 * Show more). Used by the section lists (/explore/<section>) and the parishes page.
 */
import { useEffect, useRef, useState, type Ref } from "react";
import { Keyboard, Platform, RefreshControl, useWindowDimensions, View } from "react-native";

import { announce, focusAfterSheet, focusScreenReaderOn, useVoiceFor, type ViewRef } from "@/a11y";
import { problemIn } from "@/api/errors";
import type { Reload } from "@/api/hooks";
import type { PagedState } from "@/api/paged";
import type { HistoryEvent, ItemSummary, SectionKey } from "@/api/types";
import {
  Accordion,
  AnswerProblem,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Focusable,
  Icon,
  ListRow,
  Notice,
  PageHero,
  problemWords,
  SavedCopy,
  Sheet,
  Skeleton,
  Text,
} from "@/components";
import { useCopyShown } from "@/components/LoadProblem";
import { haptics } from "@/feedback/haptics";
import { type MessageKey, type Translate, useT } from "@/i18n";
import { contentLang, filterWords, historyLinkWords, historyWords } from "@/i18n/content";
import { formatNumber } from "@/i18n/format";
import { comma } from "@/i18n/typography";
import { offlineNow, useOfflineNow } from "@/offline/network";
import { noAnswerWords } from "@/offline/words";
import { openExternal, pageForLink, pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useWhenShown } from "@/routes/whenShown";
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

/** No pull to refresh spins for longer than this. */
const REFRESH_MAX_MS = 10_000;

/**
 * Pull to refresh (DESIGN-1.1 §4): the light tick when it triggers; the spinner stays until the
 * page has its answer. What stands in the way is said, in the words of the page's own notice (which
 * is not new then, and does not speak): `words` as problemWords takes them, offline or not as the
 * phone is when they are said (round 4).
 */
export function usePullToRefresh(
  reload: Reload,
  words: Omit<Parameters<typeof problemWords>[2], "offline">,
) {
  const t = useT();
  const { colors } = useTheme();
  const shown = useWhenShown();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    haptics.light();
    setRefreshing(true);
    const id = setTimeout(() => setRefreshing(false), REFRESH_MAX_MS);
    const failure = await reload();
    clearTimeout(id);
    setRefreshing(false);
    const problem = failure && problemIn(failure);
    if (problem && shown.current) {
      announce(problemWords(t, problem, { ...words, offline: offlineNow() }));
    }
  };
  return (
    <RefreshControl
      refreshing={refreshing}
      tintColor={colors.accent}
      colors={[colors.accent]}
      accessibilityLabel={refreshLabel(t("today.refresh"))}
      onRefresh={() => void onRefresh()}
    />
  );
}

/**
 * The end of a list: how many are shown of how many (a `total` of null: nobody knows, and then
 * nothing is said of it), then Show more across the column. The screen reader goes on with the
 * first row that came (useShowMore). When none came, though the website had counted more, the
 * count is the answer, and has the cursor where the button goes.
 */
export function MoreFooter({
  list,
  showMore,
}: {
  list: Pick<
    PagedState<unknown, unknown>,
    "key" | "items" | "hasMore" | "loadingMore" | "moreError"
  > & { page: { total: number | null } | null };
  showMore: () => void;
}) {
  const t = useT();
  const page = useWhenShown();
  const offline = useOfflineNow();
  const countRef = useRef<ViewRef>(null);
  const { key, hasMore, loadingMore, moreError } = list;
  const shown = list.items.length;
  const total = list.page ? list.page.total : 0;
  const count =
    total === null
      ? null
      : t("list.shownOf", {
          shown: formatNumber(shown, t.locale),
          total: formatNumber(total, t.locale),
        });
  /** The list that Show more was pressed under, and how many there were then. */
  const from = useRef<{ key: string; shown: number } | null>(null);
  const problem = moreError && problemIn(moreError);
  /** Why the next ones did not come; no answer: offline or not as the phone is now (round 4). */
  const moreFailed = (off: boolean) =>
    problem === "offline"
      ? noAnswerWords(t, off)
      : t(
          problem === "busy" || problem === "soon"
            ? "site:auth.error.rateLimited"
            : "list.moreFailed",
        );
  useEffect(() => {
    if (from.current === null || loadingMore) return;
    const before = from.current;
    from.current = null;
    // Another list by now, or this one read anew: nobody waits for that answer any more.
    const answered = before.key !== key || shown > before.shown || moreError !== null;
    if (answered || count === null || !page.current) return;
    if (hasMore) announce(count);
    else focusScreenReaderOn(countRef, 250);
  }, [key, shown, loadingMore, hasMore, moreError, count, page]);
  if (total === 0 || (total === null && !hasMore)) return null;
  return (
    <View style={{ padding: space.gutter, paddingTop: site.heroBottom, gap: space.close }}>
      {count === null ? null : (
        <View ref={countRef} accessible accessibilityLabel={count} testID="list-count">
          <Text variant="meta" tone="faint" style={{ textAlign: "center" }}>
            {count}
          </Text>
        </View>
      )}
      {moreError ? (
        <Notice
          live
          testID="more-failed"
          tone="error"
          text={moreFailed(offline)}
          // Said as before round 4 (the words offline are what they were), in the words of now.
          sayKey={moreFailed(true)}
        />
      ) : null}
      {hasMore ? (
        <Button
          variant="secondary"
          label={t("list.showMore")}
          busy={loadingMore}
          onPress={() => {
            from.current = { key, shown };
            showMore();
          }}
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

/** Above a list: that it is this phone's copy, is on its way, could not be had, or is empty. */
export function ListNotices({
  list,
  title,
  cards,
}: {
  list: Pick<PagedState<unknown, unknown>, "items" | "status" | "error" | "copy" | "reload">;
  title: string;
  cards: boolean;
}) {
  const t = useT();
  const copyShown = useCopyShown(list.copy);
  return (
    <>
      {list.copy ? (
        <View style={copyShown ? { padding: space.gutter } : null}>
          <SavedCopy answer={list} testID="list-offline" />
        </View>
      ) : null}
      {list.status === "loading" ? (
        <Skeleton what={title} layout={cards ? "cards" : "list"} rows={8} testID="list-skeleton" />
      ) : null}
      {list.status === "error" ? (
        <View style={{ padding: space.gutter }}>
          <AnswerProblem answer={list} />
        </View>
      ) : null}
      {list.status === "ready" && !list.items.length ? (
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
export function HistoryRow({ ref, e }: { ref?: Ref<ViewRef>; e: HistoryEvent }) {
  const t = useT();
  const { minTarget } = useTheme();
  const voice = useVoiceFor();
  const router = useNav();
  const said = historyWords(t, e);
  const facts = [said.date, said.kind, e.location, said.era].filter(Boolean).join(" · ");
  // The document has its own link ("Read the document: …"): the API's second one to the same
  // page is left out.
  const links = (e.links ?? []).filter((l) => l.url !== e.document?.url);
  const pageOf = (l: { url: string; external?: boolean }) =>
    l.external ? null : pageForLink(l.url);
  const open = (l: { url: string; external?: boolean }) => {
    const page = pageOf(l);
    if (page) router.push(page as never);
    else openExternal(l.url);
  };
  return (
    <Accordion
      ref={ref}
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
            accessibilityHint={pageOf(e.document) ? undefined : t("common.opensBrowser")}
            onPress={() => open(e.document!)}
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
              accessibilityHint={pageOf(l) ? undefined : t("common.opensBrowser")}
              onPress={() => open(l)}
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
  ref,
  item,
  section,
  fill,
}: {
  ref?: Ref<ViewRef>;
  item: ItemSummary;
  section: SectionKey;
  fill?: boolean;
}) {
  const t = useT();
  const router = useNav();
  return (
    <Card
      ref={ref}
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
