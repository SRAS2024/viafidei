import { useRouter } from "expo-router";
import { createContext, use, useState, type ReactNode } from "react";
import { View } from "react-native";

import type { Block, Mention, PrayerText } from "@/api/types";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { PrayerView } from "./PrayerView";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

type Mentions = { open: (slug: string) => void };
const MentionContext = createContext<Mentions | null>(null);

/**
 * The prayers a page names (`prayers` of §3.4). A named prayer opens in place, in a sheet,
 * as the website opens it beside the text; one the page doesn't carry opens its own page.
 */
export function MentionProvider({
  prayers,
  children,
}: {
  prayers: PrayerText[] | undefined;
  children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<PrayerText | null>(null);
  const value: Mentions = {
    open: (slug) => {
      const p = prayers?.find((x) => x.slug === slug);
      if (p) setOpen(p);
      else router.push(`/prayers/${encodeURIComponent(slug)}`);
    },
  };
  return (
    <MentionContext value={value}>
      {children}
      <Sheet
        visible={open !== null}
        title={open?.title ?? ""}
        onClose={() => setOpen(null)}
        testID="prayer-sheet"
      >
        {open ? (
          <View style={{ paddingHorizontal: 16 }}>
            <PrayerView prayer={open} />
          </View>
        ) : null}
      </Sheet>
    </MentionContext>
  );
}

/** Splits text at the mention offsets (UTF-16, as JavaScript strings are). */
export function splitMentions(
  text: string,
  mentions: Mention[] = [],
): { text: string; slug?: string }[] {
  const sorted = [...mentions]
    .filter((m) => m.start >= 0 && m.end <= text.length && m.end > m.start)
    .sort((a, b) => a.start - b.start);
  const out: { text: string; slug?: string }[] = [];
  let at = 0;
  for (const m of sorted) {
    if (m.start < at) continue;
    if (m.start > at) out.push({ text: text.slice(at, m.start) });
    out.push({ text: text.slice(m.start, m.end), slug: m.slug });
    at = m.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

function TextBlock({
  text,
  mentions,
  lang,
}: {
  text: string;
  mentions?: Mention[];
  lang?: string;
}) {
  const ctx = use(MentionContext);
  const { colors } = useTheme();
  const t = useT();
  const parts = splitMentions(text, ctx ? mentions : []);
  return (
    <Text variant="body" lang={lang}>
      {parts.map((p, i) =>
        p.slug && ctx ? (
          <Text
            key={i}
            variant="body"
            accessibilityRole="link"
            accessibilityHint={t("blocks.mentionHint")}
            onPress={() => ctx.open(p.slug!)}
            style={{ color: colors.link, textDecorationLine: "underline" }}
          >
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </Text>
  );
}

/** Reading text (§3.4): instructions as prose, words to say set as prayer. */
export function Blocks({ blocks, lang }: { blocks: Block[]; lang?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.close }}>
      {blocks.map((b, i) => {
        if (b.kind === "spoken" && Array.isArray(b.lines)) {
          // The website's .vf-spoken: words to say, set off by a 2 pt rule at the left.
          return (
            <View
              key={i}
              style={{
                borderLeftWidth: 2,
                borderLeftColor: colors.ruleStrong,
                paddingLeft: space.close + 2,
                paddingVertical: 2,
              }}
            >
              <Text variant="prayer" lang={lang}>
                {b.lines.join("\n")}
              </Text>
            </View>
          );
        }
        if (typeof b.text === "string" && b.text) {
          return <TextBlock key={i} text={b.text} mentions={b.mentions} lang={lang} />;
        }
        return null;
      })}
    </View>
  );
}
