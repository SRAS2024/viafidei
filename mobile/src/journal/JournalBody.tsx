import { View } from "react-native";

import { useT } from "@/i18n";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { parseJournal, plain, type JournalBlock, type Run } from "./model";

/** One line of words with its bold and italic (nested text: it flows and wraps as one). */
function Runs({
  runs,
  variant = "body",
  headingLevel,
}: {
  runs: readonly Run[];
  variant?: "body" | "subsection";
  headingLevel?: boolean;
}) {
  return (
    <>
      {runs.map((r, i) =>
        r.bold || r.italic ? (
          <Text key={i} variant={variant} weight={r.bold ? "strong" : undefined} italic={r.italic}>
            {r.text}
          </Text>
        ) : (
          <Text key={i} variant={variant} weight={headingLevel ? "strong" : undefined}>
            {r.text}
          </Text>
        ),
      )}
    </>
  );
}

const joinLines = (lines: readonly (readonly Run[])[]) => lines.map((l) => plain(l)).join(" ");

/**
 * An entry's words as the website's printed page shows them (1.3, J1): "## " lines are
 * headings (the screen reader's heading navigation finds them), "> " lines a quotation under a
 * rule, "- " lines a bulleted list and numbered lines a numbered list, **bold** and _italic_
 * styled. Each block is one stop for the screen reader with its marks gone ("• " is said
 * "bullet"; a quotation is introduced as one; numbers are spoken as written).
 */
export function JournalBody({ body, testID }: { body: string; testID?: string }) {
  const { colors } = useTheme();
  const t = useT();
  const blocks = parseJournal(body);
  const render = (b: JournalBlock, i: number) => {
    switch (b.kind) {
      case "heading":
        return (
          <View
            key={i}
            accessible
            accessibilityRole="header"
            accessibilityLabel={plain(b.runs)}
            style={{ paddingTop: space.close }}
          >
            <Text variant="subsection">
              <Runs runs={b.runs} variant="subsection" headingLevel />
            </Text>
          </View>
        );
      case "quote":
        return (
          <View
            key={i}
            accessible
            accessibilityLabel={`${t("journals.quote")}. ${joinLines(b.lines)}`}
            style={{
              borderLeftWidth: 3,
              borderLeftColor: colors.ruleControl,
              paddingLeft: space.gutter,
            }}
          >
            {b.lines.map((line, j) => (
              <Text key={j} variant="body" tone="soft" italic>
                {plain(line)}
              </Text>
            ))}
          </View>
        );
      case "bullets":
        return (
          <View key={i} role="list" testID="journal-list" style={{ gap: space.tight }}>
            {b.items.map((item, j) => (
              <View
                key={j}
                accessible
                accessibilityLabel={`• ${plain(item)}`}
                role="listitem"
                style={{ flexDirection: "row", gap: space.close }}
              >
                <Text variant="body" aria-hidden>
                  •
                </Text>
                <Text variant="body" style={{ flex: 1 }}>
                  <Runs runs={item} />
                </Text>
              </View>
            ))}
          </View>
        );
      case "numbers":
        return (
          <View key={i} role="list" testID="journal-list" style={{ gap: space.tight }}>
            {b.items.map((item, j) => (
              <View
                key={j}
                accessible
                accessibilityLabel={`${item.mark} ${plain(item.runs)}`}
                role="listitem"
                style={{ flexDirection: "row", gap: space.close }}
              >
                <Text variant="body" aria-hidden style={{ minWidth: 28 }}>
                  {item.mark}
                </Text>
                <Text variant="body" style={{ flex: 1 }}>
                  <Runs runs={item.runs} />
                </Text>
              </View>
            ))}
          </View>
        );
      default:
        return (
          <View key={i} accessible accessibilityLabel={joinLines(b.lines)}>
            {b.lines.map((line, j) => (
              <Text key={j} variant="body">
                <Runs runs={line} />
              </Text>
            ))}
          </View>
        );
    }
  };
  return (
    <View testID={testID} style={{ gap: space.gutter }}>
      {blocks.map(render)}
    </View>
  );
}
