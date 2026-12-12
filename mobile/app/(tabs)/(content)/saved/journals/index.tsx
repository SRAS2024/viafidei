import { View } from "react-native";

import { useWhileSignedIn } from "@/account/useMember";
import { Card } from "@/components/Card";
import { LoadProblem, useLoading } from "@/components/LoadProblem";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { useLocale, useT } from "@/i18n";
import { refreshJournals } from "@/journal/actions";
import type { JournalHere } from "@/journal/model";
import { SAVED_JOURNALS } from "@/journal/paths";
import { CenteredEmpty } from "@/mycontent/SavedParts";
import { useNav } from "@/routes/nav";
import { formatDate } from "@/screens/time";
import { journalsHere, useJournals } from "@/store/journals";
import { space } from "@/theme/tokens";
import { waitsLine } from "@/waiting/words";

/**
 * Saved › Journals (1.3, J1): the member's journals, newest date first, each a card with its
 * title and, faded under it, its date (no icons). "+" at the top right opens a new one. With
 * none, "No Journals" stands faded in the page. The list is kept on the phone, so it reads
 * offline; when the server's cannot be had, the page says why under it. What was saved here and
 * is not in the account yet stands in its place, and says so. A server without journals yet says
 * so calmly, and only what was written here is shown.
 */
export default function JournalsPage() {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const here = useWhileSignedIn(useJournals(journalsHere));
  const fetched = useWhileSignedIn(useJournals((s) => s.fetched));
  const unavailable = useWhileSignedIn(useJournals((s) => s.unavailable));
  const entries = unavailable ? here.filter((e) => e.waits) : here;
  const { problem, load } = useLoading(refreshJournals);

  const card = (e: JournalHere) => (
    <View style={{ paddingHorizontal: space.gutter }}>
      <Card
        testID={`journal-${e.id}`}
        title={e.title}
        subtitle={formatDate(e.date, locale, { month: "long", day: "numeric", year: "numeric" })}
        waits={waitsLine(t, e.waits)}
        hint={t("journals.open.hint")}
        onPress={() => nav.navigate(`${SAVED_JOURNALS.base}/${e.id}`)}
      />
    </View>
  );

  // With none, the words stand in the middle of the page, as on the other Saved pages.
  const empty = unavailable ? (
    <CenteredEmpty testID="journals-unavailable" text={t("journals.unavailable")} />
  ) : entries.length ? null : fetched ? (
    <CenteredEmpty testID="journals-empty" text={t("journals.empty")} />
  ) : problem ? (
    <View style={{ paddingHorizontal: space.gutter }}>
      <LoadProblem problem={problem} load={load} />
    </View>
  ) : (
    <View style={{ paddingHorizontal: space.gutter }}>
      <Text variant="meta" tone="faint" accessibilityLiveRegion="polite">
        {t("site:common.loading")}
      </Text>
    </View>
  );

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
              onPress: () => nav.navigate(`${SAVED_JOURNALS.base}/new`),
            }
      }
      list={{
        data: entries,
        keyExtractor: (e) => e.id,
        gap: space.close,
        renderItem: card,
        footer:
          problem && (entries.length || fetched) ? (
            <View style={{ paddingHorizontal: space.gutter, paddingTop: space.close }}>
              <LoadProblem problem={problem} saved load={load} />
            </View>
          ) : null,
      }}
    >
      {empty}
    </Screen>
  );
}
