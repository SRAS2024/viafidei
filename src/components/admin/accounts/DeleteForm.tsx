import Link from "next/link";

import { PasswordField } from "@/components/admin/PasswordField";
import { memberPath } from "@/lib/accounts/form-answers";
import { DELETE_REASONS } from "@/lib/accounts/member-actions";
import type { Refusal } from "@/lib/accounts/outcomes";
import { Refused } from "./Refused";

/** Deletes an account for good: a question to open, a reason and the admin's password again. */
export function DeleteForm({
  userId,
  name,
  held,
  refusal,
}: {
  userId: string;
  name: string;
  held: boolean;
  refusal: Refusal | null;
}) {
  const refused = "delete-refused";
  return (
    <details className="admin__disclosure" open={refusal !== null}>
      <summary>Delete {name}</summary>
      <div className="admin__confirm admin-accounts__stack">
        <Refused id={refused} refusal={refusal} />
        <p>Are you sure you want to delete {name}&rsquo;s account?</p>
        <p>
          This permanently erases the account and every piece of saved content (journal entries,
          goals, saved prayers, saints, devotions, parishes, apparitions). This cannot be undone.
        </p>
        <p>
          {held
            ? "If you are not sure, leave the account on hold instead: a hold can be lifted."
            : "If you are not sure, put the account on hold instead: a hold can be lifted."}
        </p>
        <form method="post" action={`/api${memberPath(userId)}/delete`} className="admin__form">
          <label htmlFor="delete-reason">Reason</label>
          <select
            id="delete-reason"
            name="reason"
            className="field"
            required
            defaultValue=""
            aria-invalid={refusal?.code === "reason" ? true : undefined}
            aria-describedby={refusal?.code === "reason" ? refused : undefined}
          >
            <option value="">Choose a reason</option>
            {Object.entries(DELETE_REASONS).map(([code, words]) => (
              <option key={code} value={code}>
                {words}
              </option>
            ))}
          </select>
          <PasswordField
            id="delete-password"
            name="password"
            label="Retype the admin password to confirm"
            shows="password"
            autoComplete="current-password"
            describedBy={refusal?.code === "password" ? refused : undefined}
            invalid={refusal?.code === "password"}
          />
          <div className="admin__actions">
            <Link href={memberPath(userId)} className="btn btn--quiet">
              Cancel
            </Link>
            <button type="submit" className="btn btn--danger">
              Delete
            </button>
          </div>
        </form>
      </div>
    </details>
  );
}
