"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { deskRequest } from "../ticket/client";
import {
  AVAILABILITY_ENDPOINT,
  AVAILABILITY_HINT,
  AVAILABILITY_LABEL,
  availabilityFailure,
  availabilitySentence,
  availabilityState,
} from "./model";

/**
 * The Availability switch, at the top right of the Support area: On, and routing may give this
 * admin new tickets and tickets a person reopens (never past ten open); Off, and it gives them
 * none. Tickets already assigned stay where they are.
 *
 * The WAI-ARIA switch pattern: one button with `role="switch"` and `aria-checked`, named by its
 * visible label "Availability"; the "On" / "Off" drawn beside the track is hidden from the
 * screen reader, which already says "on" or "off" from `aria-checked`, so the name never
 * changes as the state does. What the switch means is its description, a `hidden` span:
 * VoiceOver says it once, as the switch's hint, and does not stop on it again as text after the
 * switch.
 *
 * It is a form first. Without JavaScript the button submits `available=<the other state>` and
 * `return=<this page>` to the route, which answers with a 303 back to that page (checked on the
 * server to be a Support page) and its `?done=` line. With JavaScript the same submit is sent as
 * JSON, the switch moves only when the route says it moved, and the route's sentence is put in a
 * polite status line (a refusal in an alert line) that is in the page from the start, so it is
 * announced; the focus stays on the switch. While a change is on its way a second press is
 * ignored rather than the button disabled, because disabling the focused button would drop the
 * focus.
 */
export function AvailabilitySwitch({ initial, returnTo }: { initial: boolean; returnTo: string }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);
  const inFlight = useRef(false);

  // The layout drawn again (a refresh) is the server's newer word.
  useEffect(() => {
    setOn(initial);
  }, [initial]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setSaid(null);
    try {
      const reply = await deskRequest(AVAILABILITY_ENDPOINT, { body: { available: !on } });
      const available = reply?.data?.["available"];
      if (reply !== null && reply.ok && typeof available === "boolean") {
        setOn(available);
        setSaid({ ok: true, message: availabilitySentence(available) });
      } else {
        setSaid({ ok: false, message: availabilityFailure(reply) });
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="desk-switch" method="post" action={AVAILABILITY_ENDPOINT} onSubmit={submit}>
      <input type="hidden" name="available" value={on ? "false" : "true"} />
      <input type="hidden" name="return" value={returnTo} />
      <button
        className="desk-switch__button"
        type="submit"
        role="switch"
        aria-checked={on}
        aria-describedby={hintId}
        aria-busy={busy ? true : undefined}
      >
        <span className="desk-switch__label">{AVAILABILITY_LABEL}</span>
        <span className="desk-switch__track" aria-hidden="true">
          <span className="desk-switch__thumb" />
        </span>
        <span className="desk-switch__state" aria-hidden="true">
          {availabilityState(on)}
        </span>
      </button>
      <span id={hintId} hidden>
        {AVAILABILITY_HINT}
      </span>
      <p className="desk-switch__said" role="status">
        {said !== null && said.ok ? said.message : ""}
      </p>
      <p className="desk-switch__said desk-switch__said--error" role="alert">
        {said !== null && !said.ok ? said.message : ""}
      </p>
    </form>
  );
}
