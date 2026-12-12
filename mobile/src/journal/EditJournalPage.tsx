import { useCallback, useState } from "react";

import { useWhileSignedIn } from "@/account/useMember";
import { NotHere, useLoading } from "@/components/LoadProblem";
import { Screen } from "@/components/Screen";
import { useT } from "@/i18n";
import { findJournal, useJournals } from "@/store/journals";
import { loadJournal } from "./actions";
import { JournalForm } from "./JournalForm";
import type { JournalHere } from "./model";
import type { JournalPlace } from "./paths";

/**
 * Change a journal: the same page as a new one, with its words. It opens on the phone's copy
 * (so it works offline), and keeps the copy it opened with: what is typed stays on the page even
 * when the journal is deleted elsewhere meanwhile.
 */
export function EditJournalPage({ id, place }: { id: string; place: JournalPlace }) {
  const t = useT();
  const here = useWhileSignedIn(useJournals((s) => findJournal(s, id)));
  const [entry, setEntry] = useState<JournalHere | null>(null);
  if (!entry && here) setEntry(here);
  const ask = useCallback(
    async () =>
      findJournal(useJournals.getState(), id) ? ({ ok: true } as const) : loadJournal(id),
    [id],
  );
  const { problem, gone, load } = useLoading(ask, here !== null);

  if (entry) return <JournalForm entry={entry} place={place} />;
  return (
    <Screen
      header="stack"
      title={t("site:profile.journal.editEntry")}
      titlePending={!gone}
      align="start"
      testID="screen-journal-edit"
    >
      <NotHere
        testID="journal-gone"
        gone={gone ? t("journals.gone") : null}
        problem={problem}
        load={load}
      />
    </Screen>
  );
}
