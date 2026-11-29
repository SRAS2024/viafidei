import { useRouter } from "expo-router";
import { View } from "react-native";

import { Button, Notice, Screen, Skeleton, Text } from "@/components";
import { useT } from "@/i18n";
import { useAgreementDoc } from "@/screens/AgreementBlock";
import { space } from "@/theme/tokens";

/** Pure and tested: the Agreement's Markdown as headings, paragraphs and list items. */
export function agreementBlocks(
  md: string,
): { kind: "h1" | "h2" | "h3" | "p" | "li"; text: string }[] {
  const out: { kind: "h1" | "h2" | "h3" | "p" | "li"; text: string }[] = [];
  let para: string[] = [];
  const end = () => {
    if (para.length) out.push({ kind: "p", text: para.join(" ") });
    para = [];
  };
  const clean = (s: string) =>
    s
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .trim();
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (!line) end();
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

/**
 * The full Via Fidei Agreement, in the app (not a browser): one heading per Part and per
 * section, so the rotor's Headings and TalkBack's heading navigation move section by
 * section. Ends with Back.
 */
export default function AgreementTextScreen() {
  const t = useT();
  const router = useRouter();
  const { doc, loading } = useAgreementDoc();
  const blocks = doc?.body ? agreementBlocks(doc.body) : [];
  return (
    <Screen
      header="stack"
      title={doc?.title ?? t("profile.agreement")}
      titlePending={loading}
      testID="screen-agreement-text"
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {loading ? <Skeleton what={t("profile.agreement")} layout="detail" /> : null}
        {!loading && !doc ? <Notice tone="offline" text={t("offline.nothingSaved")} /> : null}
        {doc ? (
          <Text variant="meta" tone="faint">
            {`${doc.version} · ${doc.effectiveDate}`}
          </Text>
        ) : null}
        {doc?.screen.englishShown ? (
          <Text variant="meta" tone="faint">
            {doc.screen.englishShown}
          </Text>
        ) : null}
        {blocks
          .filter((b, i) => !(i === 0 && b.kind === "h1"))
          .map((b, i) =>
            b.kind === "p" ? (
              <Text key={i} variant="body" lang={doc?.locale}>
                {b.text}
              </Text>
            ) : b.kind === "li" ? (
              <Text key={i} variant="body" accessibilityLabel={b.text} lang={doc?.locale}>
                {`•  ${b.text}`}
              </Text>
            ) : (
              <Text
                key={i}
                variant={b.kind === "h3" ? "cardTitle" : b.kind === "h2" ? "subsection" : "section"}
                accessibilityRole="header"
                lang={doc?.locale}
              >
                {b.text}
              </Text>
            ),
          )}
        <Button variant="secondary" label={t("nav.back")} onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
