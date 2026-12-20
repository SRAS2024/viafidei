import { useState } from "react";
import { Platform, View, type AccessibilityActionEvent } from "react-native";

import { announce, useVoiceFor } from "@/a11y";
import type { PrayerLine, PrayerText, PrayerVariant } from "@/api/types";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { PRAYER_LANGUAGES, useSettings, type PrayerLanguage } from "@/store/settings";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { Box, BoxRow } from "./Boxes";
import { Text } from "./Text";

const SILENT_ROLES = new Set(["symbol", "separator"]);

/**
 * TalkBack's double tap on a language box (1.5, round 4). Taken as Android's click, it says the
 * state the box had ("off") before the language and its new state ("on") whenever the app is a
 * moment slow: one press, two states. Taken as the "activate" action, it comes to the app alone,
 * and Android says only the new state. Box counts it as a press, so two at once are one, as two
 * touches are. VoiceOver has no such click, and an action named on iOS would be offered in
 * VoiceOver's Actions rotor, so this is Android's only.
 */
const ACTIVATE = [{ name: "activate" }];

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
  const voice = useVoiceFor();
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
                accessibilityLanguage={voice(variant.lang)}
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
 * Pure and tested: the website's language boxes for a prayer (PrayerLanguageToggle): the
 * vernacular (the reader's language, else English: `prayer.shown`) is the implicit default
 * and has no box; every other language the prayer carries (Latin, Greek, another
 * translation) has one. A prayer in one language has none.
 */
export function prayerLanguages(prayer: PrayerText): {
  vernacular: PrayerVariant | undefined;
  alternates: PrayerVariant[];
} {
  const vernacular =
    prayer.variants.find((v) => v.code === prayer.shown) ??
    prayer.variants.find((v) => v.code === "en") ??
    prayer.variants[0];
  return { vernacular, alternates: prayer.variants.filter((v) => v !== vernacular) };
}

/**
 * A prayer as the website sets it (PrayerLanguageToggle): its language boxes close above the
 * text, then the text in its own language (VoiceOver switches voice). Each box is a toggle
 * ("Latin, on"): pressing one shows that language and pressing it again goes
 * back to the vernacular. The choice is the reader's prayer language (Profile settings), so
 * it carries to every prayer that has that language, as the website keeps it for the
 * session and on a member's profile. A machine translation says so, discreetly.
 */
export function PrayerView({
  prayer,
  showChips = true,
  testID,
}: {
  prayer: PrayerText;
  /** The language boxes (off where a page draws its own). */
  showChips?: boolean;
  testID?: string;
}) {
  const t = useT();
  const preferred = useSettings((s) => s.prayerLanguage);
  const setPreferred = useSettings((s) => s.setPrayerLanguage);
  const [code, setCode] = useState(() => initialVariant(prayer, preferred));
  // A choice made on another prayer of the page (a guide's prayers, a novena's) is followed
  // here too, as the website broadcasts it to every prayer on the page.
  const [seen, setSeen] = useState(preferred);
  if (seen !== preferred) {
    setSeen(preferred);
    setCode(initialVariant(prayer, preferred));
  }
  const { vernacular, alternates } = prayerLanguages(prayer);
  const variant = prayer.variants.find((v) => v.code === code) ?? vernacular;
  if (!variant) return null;
  const languageName = (v: PrayerVariant) => {
    const key = `site:prayerLanguage.${v.code}` as const;
    const name = t(key);
    return name === key.slice(5) ? v.label : name;
  };
  const choose = (v: PrayerVariant) => {
    const back = v.code === variant.code && vernacular ? vernacular : v;
    setCode(back.code);
    haptics.selection();
    // Kept as the reader's prayer language when it is one of them (the website keeps it too).
    const kept = back === vernacular ? null : back.code;
    if (kept === null || (PRAYER_LANGUAGES as readonly string[]).includes(kept)) {
      setPreferred(kept as PrayerLanguage | null);
    }
    announce(languageName(back));
  };
  return (
    <View style={{ gap: space.close }} testID={testID}>
      {showChips && alternates.length ? (
        <BoxRow
          label={t("site:prayerLanguage.groupFor", { title: prayer.title })}
          testID={testID ? `${testID}-languages` : undefined}
        >
          {alternates.map((v) => (
            <Box
              key={v.code}
              label={languageName(v)}
              pressed={variant.code === v.code}
              onPress={() => choose(v)}
              {...(Platform.OS === "android"
                ? {
                    accessibilityActions: ACTIVATE,
                    onAccessibilityAction: (e: AccessibilityActionEvent) => {
                      if (e.nativeEvent.actionName === "activate") choose(v);
                    },
                  }
                : null)}
              testID={`language-${v.code}`}
            />
          ))}
        </BoxRow>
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
