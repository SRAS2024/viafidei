import { JournalPage } from "@/journal/JournalPage";
import { goalJournal } from "@/journal/paths";
import { useParam } from "@/routes/param";

/** A goal › one of its journal entries (1.4), as in Saved › Journals. */
export default function GoalEntryScreen() {
  const goal = useParam("id");
  const id = useParam("entry");
  return <JournalPage key={id} id={id} place={goalJournal(goal)} />;
}
