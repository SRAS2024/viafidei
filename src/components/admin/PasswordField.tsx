"use client";

import { useState } from "react";

/** A password field with a Show/Hide button, for the console's sign-in and password forms. */
export function PasswordField({
  id,
  name,
  label,
  autoComplete,
  minLength,
  describedBy,
  invalid,
  shows = label.toLowerCase(),
}: {
  id: string;
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  describedBy?: string;
  /** The password was refused, and `describedBy` says so. */
  invalid?: boolean;
  /** What the Show button shows, when the label is a sentence and no name for it. */
  shows?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="admin__password">
      <label htmlFor={id}>{label}</label>
      <div className="admin__password-row">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete={autoComplete}
          minLength={minLength}
          aria-describedby={describedBy}
          aria-invalid={invalid ? true : undefined}
          required
          className="field"
        />
        <button
          type="button"
          className="btn btn--quiet"
          aria-label={`${shown ? "Hide" : "Show"} ${shows}`}
          onClick={() => setShown((value) => !value)}
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
