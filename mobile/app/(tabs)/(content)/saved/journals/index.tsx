import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Notice } from "@/components/Notice";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { useLocale, useT } from "@/i18n";
import { refreshJournals } from "@/journal/actions";
import { failureMessage } from "@/journal/failure";
import type { JournalEntry } from "@/journal/model";
import { CenteredEmpty } from "@/mycontent/SavedParts";
import { useNav } from "@/routes/nav";
import { formatDate } from "@/screens/time";
import { useJournals } from "@/store/journals";
import { space } from "@/theme/tokens";

/**
 * Saved › Journals (1.3, J1): the member's journals, newest date first, each a card with its
 * title and, faded under it, its date (no icons). "+" at the top right opens a new one. With
 * none, "No Journals" stands faded in the page. The list is kept on the phone, so it reads
 * offline; a server without journals yet says so calmly.
 */
export default function JournalsPage() {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const entries = useJournals((s) => s.entries);
  const fetched = useJournals((s) => s.fetched);
  const unavailable = useJournals((s) => s.unavailable);
  const [problem, setProblem] = useState<"offline" | "server" | null>(null);

  const load = useCallback(async () => {
    const result = await refreshJournals();
    if (result.ok) setProblem(null);
    else if (result.failure === "offline") setProblem("offline");
    else if (result.failure !== "unavailable") setProblem("server");
    else setProblem(null);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const card = (e: JournalEntry) => (
    <View style={{ paddingHorizontal: space.gutter }}>
      <Card
        testID={`journal-${e.id}`}
        title={e.title}
        subtitle={formatDate(e.date, locale, { month: "long", day: "numeric", year: "numeric" })}
        hint={t("journals.open.hint")}
        onPress={() => nav.push(`/saved/journals/${e.id}`)}
      />
    </View>
  );

  // With none, the words stand in the middle of the page, as on the other Saved pages.
  const empty = unavailable ? (
    <CenteredEmpty testID="journals-unavailable" text={t("journals.unavailable")} />
  ) : entries.length === 0 && fetched ? (
    <CenteredEmpty testID="journals-empty" text={t("journals.empty")} />
  ) : entries.length === 0 && problem ? (
    <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
      <Notice
        tone={problem === "offline" ? "offline" : "error"}
        live
        text={t(problem === "offline" ? "offline.nothingSaved" : failureMessage("server").key)}
      />
      <Button variant="secondary" label={t("error.retry")} onPress={() => void load()} />
    </View>
  ) : entries.length === 0 ? (
    <View style={{ paddingHorizontal: space.gutter }}>
      <Text variant="meta" tone="faint" accessibilityLiveRegion="polite">
        {t("site:common.loading")}
      </Text>
    </View>
  ) : null;

  return (
    <Screen
      header="stack"
      title={t("site:profile.section.journals")}
      align="start"
      testID="screen-journals"
      headerAction={
        unavailable
          ? undefined
          : {
              icon: "plus",
              label: t("site:profile.journal.newEntry"),
              hint: t("journals.new.hint"),
              testID: "journal-new",
              onPress: () => nav.push("/saved/journals/new"),
            }
      }
      list={{
        data: unavailable ? [] : entries,
        keyExtractor: (e) => e.id,
        gap: space.close,
        renderItem: card,
        footer: (
          <>
            {problem === "offline" && entries.length > 0 ? (
              <View style={{ paddingHorizontal: space.gutter, paddingTop: space.close }}>
                <Notice tone="offline" text={t("offline.showingSaved")} />
              </View>
            ) : null}
          </>
        ),
      }}
    >
      {empty}
    </Screen>
  );
}
