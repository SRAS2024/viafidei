import { JournalForm } from "@/journal/JournalForm";
import { SAVED_JOURNALS } from "@/journal/paths";

/** A new journal: its Title, Date (today) and writing, and Save at the top right. */
export default function NewJournal() {
  return <JournalForm entry={null} place={SAVED_JOURNALS} />;
}
