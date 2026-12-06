import { JournalForm } from "@/journal/JournalForm";

/** A new journal: its Title, Date (today) and writing, and Save at the top right. */
export default function NewJournal() {
  return <JournalForm entry={null} />;
}
