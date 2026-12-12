import { JournalForm } from "@/journal/JournalForm";
import { goalJournal } from "@/journal/paths";
import { useParam } from "@/routes/param";

/** A goal › New entry (1.4): a journal written for that goal. */
export default function NewGoalEntryScreen() {
  const id = useParam("id");
  return <JournalForm key={id} entry={null} place={goalJournal(id)} />;
}
