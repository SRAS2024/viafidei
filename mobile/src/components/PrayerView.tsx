import { useState } from "react";
import { View } from "react-native";

import type { PrayerLine, PrayerText, PrayerVariant } from "@/api/types";
import { useT } from "@/i18n";
import { useSettings } from "@/store/settings";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { ChipGroup } from "./Chip";
import { Text } from "./Text";

const SILENT_ROLES = new Set(["symbol", "separator"]);

/** The words a line says aloud: drawn symbols (✠, †) and separators are not read. */
export function spokenLine(line: PrayerLine): string {
  return line.runs
    .filter((r) => !SILENT_ROLES.has(r.role))
    .map((r) => r.text)
    .join("")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Which variant opens first: the reader's chosen prayer language when this prayer has it. */
export function initialVariant(prayer: PrayerText, preferred: string | null): string {
  if (preferred && prayer.variants.some((v) => v.code === preferred)) return preferred;
  if (prayer.variants.some((v) => v.code === prayer.shown)) return prayer.shown;
  return prayer.variants[0]?.code ?? "en";
}

type Chunk = { kind: "said"; lines: PrayerLine[] } | { kind: "line"; line: PrayerLine };

/** Consecutive spoken lines read as one passage; rubrics, notes, V./R. lines stand alone. */
function chunks(lines: PrayerLine[]): Chunk[] {
  const out: Chunk[] = [];
  for (const line of lines) {
    const said = line.kind === "spoken" && !line.marker;
    const last = out[out.length - 1];
    if (said && last?.kind === "said") last.lines.push(line);
    else if (said) out.push({ kind: "said", lines: [line] });
    else out.push({ kind: "line", line });
  }
  return out;
}

function Runs({ line }: { line: PrayerLine }) {
  const { colors } = useTheme();
  const responseLine = line.kind === "response";
  return (
    <>
      {line.runs.map((r, i) => (
        <Text
          key={i}
          variant="prayer"
          // As the website sets them: rubrics and notes in italic, the people's responses in
          // blue italic.
          italic={responseLine || r.role === "rubric" || r.role === "note" || r.role === "response"}
          style={
            r.role === "response"
              ? { color: colors.response }
              : r.role === "rubric" || r.role === "note"
                ? { color: colors.inkFaint }
                : undefined
          }
        >
          {r.text}
        </Text>
      ))}
    </>
  );
}

function VariantText({ variant }: { variant: PrayerVariant }) {
  const t = useT();
  const { colors } = useTheme();
  const stanzas = variant.stanzas?.filter((s) => s.lines.length) ?? [];
  if (!stanzas.length) {
    return (
      <View style={{ gap: space.close }}>
        {variant.text
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean)
          .map((p, i) => (
            <Text key={i} variant="prayer" lang={variant.lang}>
              {p}
            </Text>
          ))}
      </View>
    );
  }
  return (
    <View style={{ gap: space.close }}>
      {stanzas.map((stanza, si) => (
        <View key={si} style={{ gap: space.hair }}>
          {chunks(stanza.lines).map((c, ci) => {
            if (c.kind === "said") {
              return (
                <Text
                  key={ci}
                  variant="prayer"
                  lang={variant.lang}
                  accessibilityLabel={c.lines.map(spokenLine).join("\n")}
                >
                  {c.lines.map((l, li) => (
                    <Text key={li} variant="prayer">
                      {li > 0 ? "\n" : ""}
                      <Runs line={l} />
                    </Text>
                  ))}
                </Text>
              );
            }
            const l = c.line;
            const words = spokenLine(l);
            if (l.kind === "rubric" || l.kind === "note") {
              return (
                <Text
                  key={ci}
                  variant="note"
                  italic
                  tone="faint"
                  lang={variant.lang}
                  accessibilityLabel={t("prayer.instruction", { text: words })}
                >
                  {l.runs.map((r) => r.text).join("")}
                </Text>
              );
            }
            if (l.kind === "heading") {
              return (
                <Text
                  key={ci}
                  variant="subsection"
                  accessibilityRole="header"
                  lang={variant.lang}
                  style={{ fontSize: 21, lineHeight: 27, marginTop: space.tight }}
                >
                  {words}
                </Text>
              );
            }
            const response = l.kind === "response";
            const said = l.marker
              ? t(response ? "prayer.response" : "prayer.versicle", { text: words })
              : words;
            return (
              <View
                key={ci}
                accessible
                accessibilityLabel={said}
                accessibilityLanguage={variant.lang}
                style={{ flexDirection: "row", gap: space.tight }}
              >
                {l.marker ? (
                  <Text
                    variant="prayer"
                    style={{ color: colors.response, minWidth: l.markerHangs ? 28 : undefined }}
                  >
                    {l.marker}
                  </Text>
                ) : null}
                <Text
                  variant="prayer"
                  lang={variant.lang}
                  style={[{ flex: 1 }, response ? { color: colors.response } : null]}
                >
                  <Runs line={l} />
                </Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * A prayer as the website sets it: language chips (English, Latin, Greek, the reader's
 * language), then the text in its own language (VoiceOver switches voice). A machine
 * translation says so, discreetly, before the words.
 */
export function PrayerView({
  prayer,
  showChips = true,
  testID,
}: {
  prayer: PrayerText;
  showChips?: boolean;
  testID?: string;
}) {
  const t = useT();
  const preferred = useSettings((s) => s.prayerLanguage);
  const [code, setCode] = useState(() => initialVariant(prayer, preferred));
  const variant = prayer.variants.find((v) => v.code === code) ?? prayer.variants[0];
  if (!variant) return null;
  const languageName = (v: PrayerVariant) => {
    const key = `site:prayerLanguage.${v.code}` as const;
    const name = t(key);
    return name === key.slice(5) ? v.label : name;
  };
  return (
    <View style={{ gap: space.close }} testID={testID}>
      {showChips && prayer.variants.length > 1 ? (
        <ChipGroup
          label={t("site:prayerLanguage.groupFor", { title: prayer.title })}
          options={prayer.variants.map((v) => ({ key: v.code, label: languageName(v) }))}
          value={variant.code}
          onChange={setCode}
        />
      ) : null}
      {variant.status === "machine" ? (
        <Text variant="meta" tone="faint" testID="machine-flag">
          {t("prayer.machine")}
        </Text>
      ) : null}
      <VariantText variant={variant} />
    </View>
  );
}
