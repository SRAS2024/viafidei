import { EditJournalPage } from "@/journal/EditJournalPage";
import { SAVED_JOURNALS } from "@/journal/paths";
import { useParam } from "@/routes/param";

/** Saved › Journals › change a journal. */
export default function EditJournalScreen() {
  const id = useParam("id");
  return <EditJournalPage key={id} id={id} place={SAVED_JOURNALS} />;
}
