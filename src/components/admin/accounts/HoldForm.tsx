import { memberPath } from "@/lib/accounts/form-answers";
import { HOLD_REASONS } from "@/lib/accounts/member-actions";
import type { Refusal } from "@/lib/accounts/outcomes";
import { SUPPORT_ADDRESS } from "@/lib/support/fields";
import { aboutNote, NoteField } from "./NoteField";
import { Refused } from "./Refused";

/**
 * Puts an account on hold: one plain form that needs no JavaScript. The yes is a box to tick,
 * refused again by the route when it is missing, which VoiceOver reads as a checkbox with its
 * sentence and never as a dialog out of nowhere.
 */
export function HoldForm({
  userId,
  name,
  refusal,
}: {
  userId: string;
  name: string;
  refusal: Refusal | null;
}) {
  const refused = "hold-refused";
  const about = (code: string) => (refusal?.code === code ? refused : undefined);
  return (
    <div className="admin-accounts__stack">
      <p className="small">
        A hold signs {name} out everywhere, on the website and in the apps. Until it is lifted they
        cannot sign in, and are told to write to {SUPPORT_ADDRESS}. Nothing they saved is removed,
        and they can still ask support for what the account holds or for its deletion.
      </p>
      <Refused id={refused} refusal={refusal} />
      <form method="post" action={`/api${memberPath(userId)}/hold`} className="admin__form">
        <label htmlFor="hold-reason">Reason</label>
        <select
          id="hold-reason"
          name="reason"
          className="field"
          required
          defaultValue=""
          aria-invalid={about("reason") ? true : undefined}
          aria-describedby={about("reason")}
        >
          <option value="">Choose a reason</option>
          {Object.entries(HOLD_REASONS).map(([code, words]) => (
            <option key={code} value={code}>
              {words}
            </option>
          ))}
        </select>
        <NoteField
          id="hold-note"
          label="Note: what happened. It is the only record of why."
          rows={4}
          refusedBy={aboutNote(refusal) ? refused : undefined}
        />
        <label className="admin__check admin-accounts__check">
          <input
            type="checkbox"
            name="confirm"
            value="yes"
            required
            aria-invalid={about("confirm") ? true : undefined}
            aria-describedby={about("confirm")}
          />{" "}
          Yes, put {name} on hold now. They are signed out at once.
        </label>
        <div className="admin__actions">
          <button type="submit" className="btn btn--danger">
            Put on hold
          </button>
        </div>
      </form>
    </div>
  );
}
