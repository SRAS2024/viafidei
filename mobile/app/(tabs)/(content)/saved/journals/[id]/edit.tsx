import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/Layout";
import { Screen } from "@/components/Screen";
import { useT } from "@/i18n";
import { loadJournal } from "@/journal/actions";
import { JournalForm } from "@/journal/JournalForm";
import { useJournals } from "@/store/journals";

/**
 * Change a journal: the same page as a new one, with its words. It opens on the phone's copy
 * (so it works offline); the form keeps the copy it opened with.
 */
export default function EditJournal() {
  const t = useT();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const entry = useJournals((s) => s.entries.find((e) => e.id === id) ?? null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (entry) return;
    void loadJournal(id).then((r) => {
      if (!r.ok && r.failure === "missing") setGone(true);
    });
  }, [id, entry]);

  if (entry) return <JournalForm key={entry.id} entry={entry} />;
  return (
    <Screen
      header="stack"
      title={t("site:profile.journal.editEntry")}
      align="start"
      testID="screen-journal-edit"
    >
      {gone ? <EmptyState testID="journal-gone" text={t("journals.gone")} /> : null}
    </Screen>
  );
}
