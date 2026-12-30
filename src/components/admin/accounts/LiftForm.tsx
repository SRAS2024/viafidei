import { memberPath } from "@/lib/accounts/form-answers";
import type { Refusal } from "@/lib/accounts/outcomes";
import { aboutNote, NoteField } from "./NoteField";
import { Refused } from "./Refused";

/** Lifts one account's hold. `from="held"` comes back to Held accounts. */
export function LiftForm({
  userId,
  name,
  refusal,
  from,
}: {
  userId: string;
  name: string;
  refusal: Refusal | null;
  from?: "held";
}) {
  const id = `lift-${userId}`;
  return (
    <form
      method="post"
      action={`/api${memberPath(userId)}/lift`}
      className="admin__form"
      aria-label={`Lift the hold on ${name}`}
    >
      {from ? <input type="hidden" name="from" value={from} /> : null}
      <Refused id={`${id}-refused`} refusal={refusal} />
      <NoteField
        id={`${id}-note`}
        label="Why the hold is lifted."
        refusedBy={aboutNote(refusal) ? `${id}-refused` : undefined}
      />
      <p className="admin__hint">They can sign in again at once.</p>
      <div className="admin__actions">
        <button type="submit" className="btn">
          Lift the hold<span className="admin-sr"> on {name}</span>
        </button>
      </div>
    </form>
  );
}
