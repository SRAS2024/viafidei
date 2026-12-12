import { View } from "react-native";

import { spoken } from "@/a11y";
import { englishShownNote, websiteOnlyPart, type AgreementPart } from "@/api/account";
import { Accordion, Button, Notice, Screen, Skeleton, Text } from "@/components";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useAgreementDoc } from "@/screens/AgreementBlock";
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

function Blocks({ blocks, lang }: { blocks: AgreementTextBlock[]; lang?: string }) {
  const { colors } = useTheme();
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
            accessibilityLanguage={lang}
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
            accessibilityLanguage={lang}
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
                  {c.head ? `${c.head}: ${c.text}` : c.text}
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
}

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
 * The Agreement's text, whole or one page of it, in the app (not a browser): one heading per
 * Part and per section, so the rotor's Headings and TalkBack's heading navigation move section
 * by section. Part 3 (Giving) is there, folded closed under a heading that says it applies
 * only to gifts made on the website (the apps never offer giving). Ends with Back.
 */
function AgreementPages({
  page,
  place,
  title,
  testID,
}: {
  page: LegalPart | "whole";
  place: LegalPlace;
  /** The page's own name; without one, the document's. */
  title?: string;
  testID: string;
}) {
  const t = useT();
  const router = useNav();
  const { doc, loading } = useAgreementDoc();
  const lang = doc?.locale;
  const outline = Array.isArray(doc?.sections) ? doc.sections : [];
  const text = agreementParts(doc?.body ? agreementBlocks(doc.body) : [], outline);
  const parts = page === "whole" ? text.parts : legalParts(text.parts, page);
  // The opening belongs to the terms.
  const preamble = page === "privacy" ? [] : text.preamble;
  return (
    <Screen
      header={place}
      align="start"
      title={title ?? doc?.title ?? t("profile.agreement")}
      titlePending={!title && loading}
      testID={testID}
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {loading ? <Skeleton what={title ?? t("profile.agreement")} layout="detail" /> : null}
        {!loading && !doc ? <Notice tone="offline" text={t("offline.nothingSaved")} /> : null}
        {doc && englishShownNote(doc) ? (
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
            <Blocks blocks={[{ kind: "h1", text: p.heading }, ...p.blocks]} lang={lang} />
          </View>
        );
      })}
      <View style={{ padding: space.gutter }}>
        <Button variant="secondary" label={t("nav.back")} onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

/**
 * Terms & Conditions, or Privacy Policy (1.4, design D8): one stored document, the Via Fidei
 * Agreement, read as two pages. "terms" is its opening, Part 1 and Part 3; "privacy" is Part 2.
 * `place`: "stack" slid in with Back (Profile › Account management, the landing), "modal" over
 * the tabs with Close.
 */
export function LegalText({ part, place }: { part: LegalPart; place: LegalPlace }) {
  const t = useT();
  return (
    <AgreementPages
      page={part}
      place={place}
      title={t(part === "terms" ? "terms.title" : "privacy.title")}
      testID={`screen-${part}`}
    />
  );
}

/** The whole Agreement on one page (/account/agreement-text: what its Read button opens). */
export function WholeAgreement({ place }: { place: LegalPlace }) {
  return <AgreementPages page="whole" place={place} testID="screen-agreement-text" />;
}
