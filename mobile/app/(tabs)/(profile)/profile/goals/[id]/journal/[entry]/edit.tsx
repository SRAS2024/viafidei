import { EditJournalPage } from "@/journal/EditJournalPage";
import { goalJournal } from "@/journal/paths";
import { useParam } from "@/routes/param";

/** Change a journal entry from its goal (1.4), as in Saved › Journals. */
export default function EditGoalEntryScreen() {
  const goal = useParam("id");
  const id = useParam("entry");
  return <EditJournalPage key={id} id={id} place={goalJournal(goal)} />;
}
