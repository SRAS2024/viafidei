import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";

import { announce, spoken, useVoiceFor } from "@/a11y";
import { prayerSoundingNow } from "@/a11y/prayerQuiet";
import { getAccountApi } from "@/api";
import {
  englishShownNote,
  websiteOnlyPart,
  type AgreementDoc,
  type AgreementPart,
} from "@/api/account";
import { againInMs, asksAgain, PAGE_WAITS_MS } from "@/api/again";
import { ApiError, problemIn } from "@/api/errors";
import {
  Accordion,
  Button,
  Notice,
  problemWords,
  Screen,
  Skeleton,
  Text,
  useScreenHandle,
} from "@/components";
import { TextLink } from "@/components/TextLink";
import { usePageNavigation } from "@/explore/navigation";
import { translatorFor, useT, type Translate } from "@/i18n";
import { isLocale, LOCALE_LABELS, type Locale } from "@/i18n/locales";
import { offlineNow, useConnection, useOfflineNow } from "@/offline/network";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

export type AgreementTextBlock =
  | { kind: "h1" | "h2" | "h3" | "p" | "li"; text: string }
  | { kind: "row"; text: string; cells: { head: string; text: string }[] };

const clean = (s: string) =>
  s
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();

const cellsOf = (line: string) =>
  line
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => clean(c));

/**
 * Pure and tested: the Agreement's Markdown as headings, paragraphs, list items and table
 * rows. A table row comes with its column names ("Name: vf_session. How long: 1 year."), so
 * a screen reader hears each row whole and never the drawn bars; rules (---) are dropped.
 */
export function agreementBlocks(md: string): AgreementTextBlock[] {
  const out: AgreementTextBlock[] = [];
  let para: string[] = [];
  let head: string[] | null = null;
  const end = () => {
    if (para.length) out.push({ kind: "p", text: para.join(" ") });
    para = [];
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("|")) {
      end();
      const cells = cellsOf(line);
      if (!head) head = cells;
      else if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
      else {
        const named = cells.map((text, i) => ({ head: head?.[i] ?? "", text }));
        out.push({
          kind: "row",
          cells: named,
          text: named
            .filter((c) => c.text)
            .map((c) => (c.head ? `${c.head}: ${c.text}` : c.text))
            .join(". "),
        });
      }
      continue;
    }
    head = null;
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (!line) end();
    else if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) end();
    else if (h) {
      end();
      const level = h[1]!.length;
      out.push({ kind: level <= 1 ? "h1" : level === 2 ? "h2" : "h3", text: clean(h[2]!) });
    } else if (/^([-*]|\d+[.)])\s+/.test(line)) {
      end();
      out.push({ kind: "li", text: clean(line.replace(/^([-*]|\d+[.)])\s+/, "")) });
    } else para.push(clean(line));
  }
  end();
  return out;
}

export type AgreementTextPart = {
  heading: string;
  part: AgreementPart | null;
  blocks: AgreementTextBlock[];
};

/**
 * Pure and tested: the text cut at its Parts. The first heading is the Agreement's own title
 * (the screen's title already says it); each later top-level heading starts a Part, matched
 * to the outline by its exact heading, else by its place among the Parts.
 */
export function agreementParts(
  blocks: AgreementTextBlock[],
  outline: AgreementPart[],
): { preamble: AgreementTextBlock[]; parts: AgreementTextPart[] } {
  const preamble: AgreementTextBlock[] = [];
  const parts: AgreementTextPart[] = [];
  let seenTitle = false;
  for (const b of blocks) {
    if (b.kind === "h1" && !seenTitle && parts.length === 0 && preamble.length === 0) {
      seenTitle = true;
      continue;
    }
    if (b.kind === "h1") {
      const part = outline.find((p) => p.heading === b.text) ?? outline[parts.length] ?? null;
      parts.push({ heading: b.text, part, blocks: [] });
      continue;
    }
    if (parts.length) parts[parts.length - 1]!.blocks.push(b);
    else preamble.push(b);
  }
  return { preamble, parts };
}

/** Drawn once for a text: what happens around it (a notice, Try again) does not draw it again. */
const Blocks = memo(function Blocks({
  blocks,
  lang,
}: {
  blocks: AgreementTextBlock[];
  lang?: string;
}) {
  const { colors } = useTheme();
  const voice = useVoiceFor();
  // A row's words after their column's name, as the text's own language joins them: "Durée : 1
  // an", "保存期限：1 年".
  const t = translatorFor(isLocale(lang) ? lang : "en");
  return (
    <>
      {blocks.map((b, i) =>
        b.kind === "p" ? (
          <Text key={i} variant="body" lang={lang}>
            {b.text}
          </Text>
        ) : b.kind === "li" ? (
          // A hanging bullet: every line of a point starts at the same edge.
          <View
            key={i}
            accessible
            accessibilityLabel={b.text}
            accessibilityLanguage={voice(lang)}
            style={{ flexDirection: "row", gap: space.tight }}
          >
            <Text variant="body" tone="faint" aria-hidden style={{ width: 12 }}>
              •
            </Text>
            <Text variant="body" lang={lang} style={{ flex: 1 }}>
              {b.text}
            </Text>
          </View>
        ) : b.kind === "row" ? (
          <View
            key={i}
            accessible
            accessibilityLabel={spoken(b.text)}
            accessibilityLanguage={voice(lang)}
            style={{
              borderLeftWidth: 2,
              borderLeftColor: colors.rule,
              paddingLeft: space.close,
              gap: space.hair,
            }}
          >
            {b.cells.map((c, j) =>
              j === 0 ? (
                <Text key={j} variant="note" weight="strong" lang={lang}>
                  {c.text}
                </Text>
              ) : (
                <Text key={j} variant="meta" tone="soft" lang={lang}>
                  {c.head ? t("explore.fact", { label: c.head, value: c.text }) : c.text}
                </Text>
              ),
            )}
          </View>
        ) : (
          <Text
            key={i}
            variant={b.kind === "h3" ? "cardTitle" : b.kind === "h2" ? "subsection" : "section"}
            accessibilityRole="header"
            lang={lang}
          >
            {b.text}
          </Text>
        ),
      )}
    </>
  );
});

/** The two pages the Agreement is read as since 1.4: Terms & Conditions, and Privacy Policy. */
export type LegalPart = "terms" | "privacy";
/** Where a page of it stands: in a stack (Back), or over the tabs (Close). */
export type LegalPlace = "stack" | "modal";

/** Part 2's stable id in the Agreement's outline (§7.5). */
const PRIVACY_PART = "privacy-policy";

/**
 * Pure and tested: the Parts one page holds. Privacy Policy is Part 2, by its stable id (by its
 * place when the server sent no outline); Terms & Conditions is every other Part, so no Part is
 * ever on neither page.
 */
export function legalParts(parts: AgreementTextPart[], page: LegalPart): AgreementTextPart[] {
  return parts.filter((p, i) => {
    const isPrivacy = p.part ? p.part.id === PRIVACY_PART : i === 1;
    return isPrivacy === (page === "privacy");
  });
}

/**
 * Why what is shown is not the server's own answer (null: it is, or will be without anybody's
 * doing). This language's copy, kept on this device: `saved` without a connection, `outdated`
 * when the server could not give its own. `otherLanguage`: the only copy kept is in another one.
 * `needsInternet`: none was ever kept, and there is no connection. `failed`: none is kept, and
 * the server could not give it.
 */
type Why = "saved" | "outdated" | "otherLanguage" | "needsInternet" | "failed";

type Reading = {
  doc: AgreementDoc | null;
  why: Why | null;
  /** The server's refusal, or that there is no connection. */
  error: ApiError | null;
  loading: boolean;
  /**
   * Whether this device keeps a copy, in any language: null until its storage has been read
   * (polish lane data, round 5: it says what the line under the bar says while the server is
   * asked).
   */
  kept: boolean | null;
};

/**
 * The Agreement's text to read (1.4, design D8): it works signed out and offline, and never
 * opens the browser. The copy kept on this device in this language is drawn at once, and the
 * server is asked for the current text meanwhile (unchanged, it answers without sending it).
 * When it cannot be asked, the kept copy stays, under a notice; with none in this language, a
 * copy in another one (named); with none at all, a sentence that says what the page needs.
 *
 * `askAgain` resolves with what is shown then, or with undefined when the page was left
 * meanwhile.
 */
function useAgreementText(locale: Locale): {
  reading: Reading;
  askAgain: () => Promise<Reading | undefined>;
} {
  const [reading, setReading] = useState<Reading>({
    doc: null,
    why: null,
    error: null,
    loading: true,
    kept: null,
  });
  const here = useRef(true);
  const ask = useCallback(async (): Promise<Reading | undefined> => {
    const api = getAccountApi();
    const kept = await api.savedAgreement(locale).catch(() => null);
    const own = kept?.locale === locale ? kept.doc : null;
    // This language's own copy is the text at once. Without it, what this device keeps is known
    // while the server is asked (round 5): a copy in another language, shown once it has
    // answered, or none.
    if (here.current) {
      setReading((r) => {
        if (!r.loading) return r;
        if (own) return { doc: own, why: null, error: null, loading: false, kept: true };
        return { ...r, kept: kept !== null };
      });
    }
    const show = (doc: AgreementDoc | null, why: Why | null, error: ApiError | null = null) => {
      if (!here.current) return undefined;
      const now: Reading = { doc, why, error, loading: false, kept: kept !== null };
      // The same words stay the same: a page being read is not drawn again.
      setReading((r) => (doc && r.doc && sameText(doc, r.doc) ? { ...now, doc: r.doc } : now));
      return now;
    };
    const answer = await api.agreementCheck(locale, true, PAGE_WAITS_MS);
    if (answer.doc && !answer.saved) return show(answer.doc, null);
    const error = answer.error ?? (answer.saved ? new ApiError("offline", 0) : null);
    const copy = answer.doc ?? kept?.doc ?? null;
    if (!copy) return show(null, error?.code === "offline" ? "needsInternet" : "failed", error);
    if (!answer.doc && !own) return show(copy, "otherLanguage", error);
    if (asksAgain(error)) return show(copy, null, error);
    return show(copy, error?.code === "offline" ? "saved" : "outdated", error);
  }, [locale]);
  useEffect(() => {
    here.current = true;
    void ask();
    return () => {
      here.current = false;
    };
  }, [ask]);
  return { reading, askAgain: ask };
}

/** Whether two answers hold the same words, in the same language. */
function sameText(a: AgreementDoc, b: AgreementDoc): boolean {
  return a.version === b.version && a.locale === b.locale && a.body === b.body;
}

/** The language a text is in, in its own name ("Español"). */
function languageOf(doc: AgreementDoc): string {
  return isLocale(doc.locale) ? LOCALE_LABELS[doc.locale] : doc.locale;
}

/**
 * What the page says over, or in place of, the text. No answer came: `offline`, the phone is
 * offline now (src/offline/network.ts offlineNow); online, Via Fidei is not answering (round 4),
 * and nothing says that the phone is offline or that the page needs the internet.
 */
function noticeWords(t: Translate, { doc, why, error }: Reading, offline: boolean): string | null {
  switch (why) {
    case null:
      return null;
    case "saved":
      return t(offline ? "offline.showingSaved" : "noAnswer.showingSaved");
    case "outdated":
      return t("error.notUpdated");
    case "otherLanguage":
      return t("terms.savedIn", { language: doc ? languageOf(doc) : "" });
    case "needsInternet":
      return t(offline ? "terms.needsInternet" : "noAnswer.nothingSaved");
    case "failed":
      return problemWords(t, (error && problemIn(error)) ?? "server", {
        server: t("error.generic"),
        offline,
      });
  }
}

/** Where the Privacy Policy opens from the terms: over the same page, in the same place. */
export type PrivacyPage = "/account/privacy" | "/profile/account/privacy";

/**
 * Terms & Conditions, or Privacy Policy (1.4, design D8): one stored document, the Via Fidei
 * Agreement, read as two pages of the app (not a browser). "terms" is its opening, Part 1 and
 * Part 3, with a link to the Privacy Policy (`privacyPage`) at the top; "privacy" is Part 2.
 * `place`: "stack" slid in with Back (Profile › Account management, the landing), "modal" over
 * the tabs with Close.
 *
 * One heading per Part and per section, so the rotor's Headings and TalkBack's heading
 * navigation move section by section. Part 3 (Giving) is there, folded closed under a heading
 * that says it applies only to gifts made on the website (the apps never offer giving). Ends
 * with Back.
 */
export function LegalText(
  props:
    | { part: "terms"; place: LegalPlace; privacyPage: PrivacyPage }
    | { part: "privacy"; place: LegalPlace },
) {
  const t = useT();
  // Another language is another text: the page starts over.
  return <LegalPage key={t.locale} {...props} />;
}

function LegalPage({
  part,
  place,
  privacyPage,
}: {
  part: LegalPart;
  place: LegalPlace;
  privacyPage?: PrivacyPage;
}) {
  const t = useT();
  const router = useNav();
  const handle = useScreenHandle();
  const navigation = usePageNavigation();
  const { reading, askAgain } = useAgreementText(t.locale);
  const { doc, why, error, loading, kept } = reading;
  const offline = useOfflineNow();
  // Round 5 (iPhone round-2 F4, Terms signed out): offline, this device's copy is told by the line
  // under the bar ("You're offline. Showing saved copies."): the notice would say it again under it.
  const lineShown = useConnection((s) => s.offline);
  const words = noticeWords(t, reading, offline);
  // What makes the notice new: its words offline, as they were before round 4. Words that change
  // only with the network are drawn anew, not said.
  const wordsKey = noticeWords(t, reading, true);
  const title = t(part === "terms" ? "terms.title" : "privacy.title");
  const [asking, setAsking] = useState(false);
  const lang = doc?.locale;
  const outline = useMemo(() => (Array.isArray(doc?.sections) ? doc.sections : []), [doc]);
  const text = useMemo(
    () => agreementParts(doc?.body ? agreementBlocks(doc.body) : [], outline),
    [doc, outline],
  );
  const parts = legalParts(text.parts, part);
  // The opening belongs to the terms.
  const preamble = part === "terms" ? text.preamble : [];
  const tryAgain = async () => {
    if (asking) return;
    setAsking(true);
    const after = await askAgain().finally(() => setAsking(false));
    if (!after) return;
    // Here at last: the button has gone, so the page is named again and read from its top. Not
    // yet: a notice that says the same words again is not heard by itself, so they are said, as
    // they are now (round 4: offline, or Via Fidei not answering).
    const now = noticeWords(t, after, true);
    if (now === null) handle.focusHeading();
    else if (now === wordsKey) announce(noticeWords(t, after, offlineNow()) ?? now);
  };
  // Too many asked at once: the text is asked for again by itself, as soon as it may be. When it
  // comes the notice goes, and the screen reader that stood on it is put on the page's heading.
  useEffect(() => {
    const ms = asking ? null : againInMs(error);
    if (ms === null) return undefined;
    const id = setTimeout(() => {
      void askAgain().then((after) => {
        if (!after || after.why || !why || navigation?.isFocused?.() === false) return;
        // Round 8, lane quiet: it came by itself: the reader is not moved over a prayer.
        if (prayerSoundingNow()) return;
        handle.focusHeading(250);
      });
    }, ms);
    return () => clearTimeout(id);
  }, [asking, error, why, askAgain, handle, navigation]);
  // This language's own copy is the text, as every page shows its saved copy; the others ask
  // the reader for something, so they are said as they appear, with Try again.
  const calm = why === "saved" || why === "outdated";
  return (
    <Screen
      header={place}
      align="start"
      title={title}
      handle={handle}
      testID={`screen-${part}`}
      // Offline, the line under the bar says what this page shows: the copy kept on this device,
      // or (none was ever kept) nothing yet (polish lane data, round 4). While the server is
      // asked (about 2 s offline), what this device keeps says it: a copy in another language
      // is shown once it has answered; none, and nothing will be (round 5: the line said saved
      // copies were shown until then). Before its storage has been read, a moment, the line
      // keeps the app's own words: where a copy is kept, as it mostly is, it is drawn then, and
      // the other words never come and go before it.
      offline={doc !== null || kept !== false ? "saved" : "connect"}
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {privacyPage ? (
          // Before an account exists this is the only way to it (App Review 5.1.1), so it is
          // here whether or not the text has come.
          <TextLink
            testID="terms-privacy"
            label={t("privacy.title")}
            onPress={() => router.push(privacyPage)}
            style={{ alignSelf: "flex-start" }}
          />
        ) : null}
        {loading ? <Skeleton what={title} layout="detail" /> : null}
        {words ? (
          <Notice
            tone={why === "failed" || why === "outdated" ? "error" : offline ? "offline" : "info"}
            text={words}
            live={!calm}
            sayKey={wordsKey ?? undefined}
            hidden={why === "saved" && lineShown}
            testID="agreement-notice"
            action={
              calm ? undefined : (
                <Button
                  variant="secondary"
                  label={t("error.retry")}
                  busy={asking}
                  testID="agreement-try-again"
                  onPress={() => void tryAgain()}
                />
              )
            }
          />
        ) : null}
        {doc && why !== "otherLanguage" && englishShownNote(doc) ? (
          <Text variant="meta" tone="faint" testID="agreement-english-shown">
            {englishShownNote(doc)}
          </Text>
        ) : null}
        <Blocks blocks={preamble} lang={lang} />
      </View>
      {parts.map((p, i) => {
        const fold = p.part
          ? websiteOnlyPart(p.part, outline, t("site:agreement.websiteOnlyNote"))
          : { folded: false, note: null };
        if (fold.folded) {
          return (
            <View
              key={`${i}:${p.heading}`}
              style={{ paddingTop: space.close, paddingHorizontal: space.gutter }}
            >
              <Accordion
                title={p.heading}
                note={fold.note}
                role="header"
                titleVariant="section"
                lang={lang}
                testID={`agreement-part-${p.part?.id ?? i}`}
              >
                <View style={{ gap: space.close }}>
                  <Blocks blocks={p.blocks} lang={lang} />
                </View>
              </Accordion>
            </View>
          );
        }
        return (
          <View
            key={`${i}:${p.heading}`}
            style={{ paddingHorizontal: space.gutter, paddingTop: space.close, gap: space.close }}
            testID={`agreement-part-${p.part?.id ?? i}`}
          >
            <Text variant="section" accessibilityRole="header" lang={lang}>
              {p.heading}
            </Text>
            <Blocks blocks={p.blocks} lang={lang} />
          </View>
        );
      })}
      <View style={{ padding: space.gutter }}>
        <Button variant="secondary" label={t("nav.back")} onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
