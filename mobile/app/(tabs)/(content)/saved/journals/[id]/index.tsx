import { JournalPage } from "@/journal/JournalPage";
import { SAVED_JOURNALS } from "@/journal/paths";
import { useParam } from "@/routes/param";

/** Saved › Journals › one journal to read. */
export default function JournalScreen() {
  const id = useParam("id");
  return <JournalPage key={id} id={id} place={SAVED_JOURNALS} />;
}
