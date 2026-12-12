import { useState, type ReactNode } from "react";
import { View } from "react-native";

import type { ReadingLayout, Readings, ReadingSection } from "@/api/types";
import { useT } from "@/i18n";
import { referenceWords } from "@/i18n/scripture";
import { openExternal } from "@/routes/links";
import { massNoteWords, readingNoteWords } from "@/screens/dayWords";
import { massLabel, readingLabel } from "@/screens/liturgyWords";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { useCardFrame } from "./Card";
import { ChipGroup } from "./Chip";
import { Focusable } from "./Focusable";
import { SegmentedControl } from "./SegmentedControl";
import { Text } from "./Text";

function ReadingBody({ layout, body }: { layout?: ReadingLayout; body: string }) {
  if (layout?.form === "verse" && layout.stanzas?.length) {
    return (
      <View style={{ gap: space.close }}>
        {layout.stanzas.map((st, i) => (
          <Text key={i} variant="prayer" lang="en">
            {st.join("\n")}
          </Text>
        ))}
      </View>
    );
  }
  const paragraphs =
    layout?.form === "prose" && layout.paragraphs?.length ? layout.paragraphs : [body];
  return (
    <View style={{ gap: space.close }}>
      {paragraphs.map((p, i) => (
        <Text key={i} variant="body" lang="en">
          {p}
        </Text>
      ))}
    </View>
  );
}

function Section({
  section,
  sourceUrl,
  sourceName,
}: {
  section: ReadingSection;
  sourceUrl?: string | null;
  sourceName?: string | null;
}) {
  const t = useT();
  const { minTarget } = useTheme();
  const [index, setIndex] = useState(0);
  const alts = section.alternatives ?? [];
  const chosen = alts[index] ?? alts[0] ?? null;
  const body = chosen ? chosen.body : section.body;
  const cited = chosen?.reference ?? section.reference ?? section.citation;
  // As the reader's own Bible writes it ("Isaías 26,1-6"), whichever Bible the text is from.
  const reference = cited ? referenceWords(t, cited) : null;
  const layout = chosen ? chosen.layout : section.layout;
  const written = chosen ? chosen.note : section.note;
  const note = written ? readingNoteWords(t, written) : null;
  const misses = !body && section.kind !== "ACCLAMATION";
  const frame = useCardFrame();
  // "Erste Lesung" in the reader's language (the table's own heading where it has one).
  const heading = readingLabel(t, section);
  // 1.1: each reading on its own card (DESIGN-1.1 §4.1), the text never cut short.
  return (
    <View
      style={[frame, { gap: space.tight, padding: space.card }]}
      testID={`reading-${section.kind}`}
    >
      <Text variant="subsection" accessibilityRole="header">
        {heading}
      </Text>
      {reference ? (
        <Text
          variant="meta"
          tone="faint"
          weight="medium"
          lang={reference.lang}
          accessibilityLiveRegion={alts.length > 1 ? "polite" : "none"}
        >
          {reference.text}
        </Text>
      ) : null}
      {alts.length > 1 ? (
        <ChipGroup
          label={t("readings.choose", { label: heading })}
          options={alts.map((a, i) => ({
            key: String(i),
            label: referenceWords(t, a.reference ?? a.citation ?? "").text,
          }))}
          value={String(index)}
          onChange={(k) => setIndex(Number(k))}
        />
      ) : null}
      {section.response?.body ? (
        // The people's response: blue italic, as the website sets it.
        <Text variant="prayer" tone="accent" italic lang="en">
          {section.response.body}
        </Text>
      ) : null}
      {body ? <ReadingBody layout={layout} body={body} /> : null}
      {misses ? (
        <View style={{ gap: space.hair }}>
          <Text variant="meta" tone="faint">
            {t("site:readings.douayMisses")}
          </Text>
          {sourceUrl ? (
            <Focusable
              accessibilityRole="link"
              accessibilityLabel={t("site:readings.readItAt", { source: sourceName ?? "USCCB" })}
              accessibilityHint={t("common.opensBrowser")}
              onPress={() => openExternal(sourceUrl)}
              style={{ minHeight: minTarget, justifyContent: "center", alignSelf: "flex-start" }}
            >
              <Text variant="meta" tone="link" style={{ textDecorationLine: "underline" }}>
                {t("site:readings.readItAt", { source: sourceName ?? "USCCB" })}
              </Text>
            </Focusable>
          ) : null}
        </View>
      ) : note ? (
        <Text variant="meta" tone="faint" lang={note.lang}>
          {note.text}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The readings of the day as the website's readings page: each reading's name, its
 * reference, the Douay-Rheims text where it is verified (the citation and a link otherwise),
 * then the credits the page shows.
 */
export function ReadingsView({
  readings,
  onChooseMass,
  title,
  inset = space.gutter,
}: {
  readings: Readings;
  onChooseMass?: (variant: string | null) => void;
  /** Drawn after the choice of Mass: the Mass shown (the calendar's readings title line). */
  title?: ReactNode;
  /** The side margins (none inside a panel that has its own, as the calendar's). */
  inset?: number;
}) {
  const t = useT();
  const { minTarget } = useTheme();
  const masses = readings.masses ?? [];
  const active = masses.find((m) => m.isActive);
  const options = masses.map((m) => ({
    key: m.variant ?? "day",
    label: massLabel(t, m, readings.date),
  }));
  const choose = (k: string) => onChooseMass?.(k === "day" ? null : k);
  const massNote = readings.massNote ? massNoteWords(t, readings.massNote) : null;
  return (
    <View style={{ paddingHorizontal: inset, gap: space.close }} testID="readings">
      {masses.length > 1 && onChooseMass ? (
        <View style={{ paddingTop: space.tight }}>
          {/* The Mass of the day or its vigil: a segmented choice (chips when there are more). */}
          {masses.length <= 3 ? (
            <SegmentedControl
              testID="mass-choice"
              label={t("site:readings.massesOnDate")}
              options={options}
              value={active ? (active.variant ?? "day") : "day"}
              onChange={choose}
            />
          ) : (
            <ChipGroup
              label={t("site:readings.massesOnDate")}
              options={options}
              value={active ? (active.variant ?? "day") : null}
              onChange={choose}
            />
          )}
        </View>
      ) : null}
      {title}
      {massNote ? (
        <Text variant="meta" tone="faint" lang={massNote.lang}>
          {massNote.text}
        </Text>
      ) : null}
      {readings.hasText === false ? (
        <Text variant="note" tone="soft">
          {t("readings.noText")}
        </Text>
      ) : null}
      {readings.sections.map((s, i) => (
        <Section
          key={`${s.kind}-${i}-${s.citation}`}
          section={s}
          sourceUrl={readings.sourceUrl}
          sourceName={readings.sourceName}
        />
      ))}
      <View style={{ gap: space.tight, paddingTop: space.tight }}>
        {readings.hasText !== false ? (
          <Text variant="meta" tone="faint">
            {t("readings.douayCredit")}
          </Text>
        ) : null}
        {readings.sourceUrl ? (
          <Focusable
            accessibilityRole="link"
            accessibilityLabel={t("readings.sourceLink", { source: readings.sourceName ?? "" })}
            accessibilityHint={t("common.opensBrowser")}
            onPress={() => openExternal(readings.sourceUrl)}
            style={{ minHeight: minTarget, justifyContent: "center", alignSelf: "flex-start" }}
          >
            <Text variant="meta" tone="link" style={{ textDecorationLine: "underline" }}>
              {t("readings.sourceLink", { source: readings.sourceName ?? "" })}
            </Text>
          </Focusable>
        ) : null}
        {readings.attribution
          ?.filter((a) => a.source === "catholic-resources" && a.note)
          .map((a) => (
            // The line its licence asks for, word for word.
            <Text key={a.source} variant="meta" tone="faint" lang="en">
              {a.note}
            </Text>
          ))}
      </View>
    </View>
  );
}
