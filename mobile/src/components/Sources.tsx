import { View } from "react-native";

import { spoken, useVoiceFor } from "@/a11y";
import type { ApiSource } from "@/api/types";
import { useLocale, useT } from "@/i18n";
import { openExternal } from "@/routes/links";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/** Pure and tested: a link's site name as the website prints it (no www.). */
export function hostOf(url: string): string {
  const m = /^https?:\/\/([^/?#]+)/i.exec(url);
  return m ? m[1]!.replace(/^www\./i, "") : url;
}

/** Pure and tested: a page address without its scheme or www., as the website prints it. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, "");
}

/** Pure and tested: who made a source and which edition ("Second edition · LEV · 1997"). */
export function editionLine(s: Pick<ApiSource, "author" | "edition" | "publisher" | "year">) {
  return [s.author, s.edition, s.publisher, s.year].filter(Boolean).join(" · ");
}

/** Pure and tested: the source's title is its site's own name ("andina.pe", "aciprensa.com"). */
export function titledByItsSite(source: Pick<ApiSource, "title" | "url">): boolean {
  return hostOf(source.url).toLowerCase() === source.title.trim().toLowerCase();
}

/**
 * Pure and tested: what a screen reader says for a source, in one stop: its title, edition,
 * note and credit, then its site (left out when it is the title itself, as "andina.pe").
 */
export function sourceLabel(source: ApiSource): string {
  const host = hostOf(source.url);
  const parts = [
    source.title,
    editionLine(source),
    source.note,
    source.credit,
    titledByItsSite(source) ? null : host,
  ];
  return spoken(
    parts
      .filter((p): p is string => Boolean(p && p.trim()))
      .map((p) => p.trim().replace(/[.\s]+$/, ""))
      .join(". "),
  );
}

/** "Licence: Public domain" in the reader's language; a link when the licence has a page. */
export function LicenceLine({ source, testID }: { source: ApiSource; testID?: string }) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const text = t("site:sources.licence", { licence: source.licence.label });
  const url = source.licence.url;
  if (!url) {
    return (
      <Text variant="meta" tone="faint" testID={testID}>
        {text}
      </Text>
    );
  }
  return (
    <Focusable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={text}
      accessibilityHint={t("common.opensBrowser")}
      onPress={() => openExternal(url)}
      style={{ minHeight: minTarget, justifyContent: "center", alignSelf: "flex-start" }}
    >
      <Text
        variant="meta"
        tone="link"
        style={{ textDecorationLine: "underline", color: colors.link }}
      >
        {text}
      </Text>
    </Focusable>
  );
}

/**
 * One source in the full list: the source itself is one stop (its title, edition, note and
 * credit, then its site; double tap opens the site), and its licence the next. Titles,
 * editions and credits are as written (English unless the title says otherwise), so that
 * stop is read in that language; the licence is in the reader's language.
 */
export function SourceEntry({ source }: { source: ApiSource }) {
  const t = useT();
  const locale = useLocale();
  const { colors } = useTheme();
  const voice = useVoiceFor();
  const english = locale === "en" ? undefined : "en";
  const edition = editionLine(source);
  const host = hostOf(source.url);
  const label = sourceLabel(source);
  // 1.5 round 5 (tablet F8): a title that is the site's own name is drawn once, as the link.
  const titleIsLink = titledByItsSite(source);
  const linkStyle = { textDecorationLine: "underline", color: colors.link } as const;
  return (
    <View
      testID={`source-${source.key}`}
      style={{
        paddingHorizontal: space.gutter,
        paddingVertical: space.close,
        gap: space.hair,
        borderBottomWidth: 1,
        borderBottomColor: colors.rule,
      }}
    >
      <Focusable
        accessibilityRole="link"
        accessibilityLabel={label}
        accessibilityHint={t("common.opensBrowser")}
        accessibilityLanguage={voice(source.titleLang ?? english)}
        onPress={() => openExternal(source.url)}
        style={({ pressed }) => ({
          gap: space.hair,
          borderRadius: siteRadius.control,
          backgroundColor: pressed ? colors.surfacePressed : "transparent",
        })}
      >
        <Text
          variant="cardTitle"
          lang={source.titleLang ?? english}
          tone={titleIsLink ? "link" : undefined}
          style={titleIsLink ? linkStyle : undefined}
        >
          {source.title}
        </Text>
        {edition ? (
          <Text variant="meta" tone="faint" lang={english}>
            {edition}
          </Text>
        ) : null}
        {source.note ? (
          <Text variant="meta" tone="soft" lang={english}>
            {source.note}
          </Text>
        ) : null}
        {source.credit ? (
          <Text variant="meta" tone="soft" lang="en">
            {source.credit}
          </Text>
        ) : null}
        {titleIsLink ? null : (
          <Text variant="meta" tone="link" style={linkStyle}>
            {host}
          </Text>
        )}
      </Focusable>
      <LicenceLine source={source} testID={`source-${source.key}-licence`} />
    </View>
  );
}

/** Pure and tested: the page numbers shown, as the website's list does (1 … 4 5 6 … 12). */
export function pageList(current: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "gap")[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push("gap");
  for (let i = left; i <= right; i++) pages.push(i);
  if (right < total - 1) pages.push("gap");
  pages.push(total);
  return pages;
}

/**
 * The page numbers at the bottom of a list (the owner's Sources: no letters, no "Page x
 * of y" line). Each number says "Page 2"; the one shown says "selected".
 */
export function PageNumbers({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (p: number) => void;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  if (pages <= 1) return null;
  return (
    // Centred under the list, as the website's pagination.
    <View style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.tight }}>
      <Text variant="meta" tone="faint" accessibilityRole="header" style={{ textAlign: "center" }}>
        {t("site:sources.pages")}
      </Text>
      <View
        testID="page-numbers"
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: space.tight,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {pageList(page, pages).map((p, i) =>
          p === "gap" ? (
            <Text key={`gap-${i}`} variant="meta" tone="faint" aria-hidden>
              …
            </Text>
          ) : (
            <Focusable
              key={p}
              testID={`page-${p}`}
              accessibilityRole="button"
              accessibilityLabel={t("site:pagination.page", { page: p })}
              accessibilityState={{ selected: p === page }}
              onPress={() => {
                if (p !== page) onPage(p);
              }}
              style={({ pressed }) => ({
                minHeight: minTarget,
                minWidth: minTarget,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: space.close,
                borderRadius: siteRadius.control,
                borderWidth: 1,
                borderColor: p === page ? (colors.accentEdge ?? colors.accent) : colors.ruleControl,
                backgroundColor:
                  p === page ? colors.accent : pressed ? colors.surfacePressed : "transparent",
              })}
            >
              <Text variant="chip" weight="medium" tone={p === page ? "onAccent" : "ink"}>
                {String(p)}
              </Text>
            </Focusable>
          ),
        )}
      </View>
    </View>
  );
}
