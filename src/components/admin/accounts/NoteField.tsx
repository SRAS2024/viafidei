import { MAX_NOTE_LENGTH, MIN_NOTE_LENGTH } from "@/lib/accounts/member-actions";

/** A written reason. The browser holds the length first; the route holds it whatever was sent. */
export function NoteField({
  id,
  label,
  rows = 3,
  refusedBy,
}: {
  id: string;
  label: string;
  rows?: number;
  /** The id of the refusal, when the note is what was refused. */
  refusedBy?: string;
}) {
  return (
    <>
      <label htmlFor={id}>
        {label} Required, at least {MIN_NOTE_LENGTH} characters.
      </label>
      <textarea
        id={id}
        name="note"
        className="field"
        rows={rows}
        required
        minLength={MIN_NOTE_LENGTH}
        maxLength={MAX_NOTE_LENGTH}
        aria-invalid={refusedBy ? true : undefined}
        aria-describedby={refusedBy}
      />
    </>
  );
}

/** Whether a refusal is about the note. */
export function aboutNote(refusal: { code: string } | null): boolean {
  return refusal !== null && (refusal.code === "note" || refusal.code === "long");
}
