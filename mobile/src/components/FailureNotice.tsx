import { useT } from "@/i18n";
import { Button } from "./Button";
import { useButtonGoes } from "./buttonGoes";
import { Notice } from "./Notice";

/** The ways a goal's, a journal's or a milestone's call fails that asking again cannot change. */
const FINAL: ReadonlySet<string> = new Set(["completed", "missing", "unavailable"]);

/** The name of its button, for who draws it among others (src/waiting/WaitsNotice.tsx). */
export const RETRY = "retry";

/**
 * Why something asked for was not done, where it was asked for: a goal, a journal, a milestone
 * (1.4). It is said as it happens, by whoever asked (announceAfterClosing); only one that stands
 * there for another cause says itself (`live`). It offers Try again where that can help. What
 * waits for the Terms & Conditions has their name on the button instead: asked again, they open.
 * The notice stays while that is under way, so the screen reader keeps its place on the button.
 */
export function FailureNotice({
  testID,
  failure,
  text,
  live = false,
  sayKey,
  busy = false,
  disabled = false,
  again,
}: {
  /** `<testID>-failure` is the notice, `<testID>-retry` its button. */
  testID: string;
  /** As the calls tell them apart (src/api/goals.ts, journal.ts, milestones.ts). */
  failure: string;
  text: string;
  live?: boolean;
  /** What makes its words new, where they also change with the network alone (Notice). */
  sayKey?: string;
  /** It is being asked for again. */
  busy?: boolean;
  /** Something else is under way. */
  disabled?: boolean;
  again: () => void;
}) {
  const t = useT();
  const final = FINAL.has(failure);
  useButtonGoes(busy ? RETRY : null, final ? [] : [RETRY]);
  return (
    <Notice
      live={live}
      sayKey={sayKey}
      testID={`${testID}-failure`}
      tone={failure === "offline" ? "offline" : "error"}
      text={text}
      action={
        final ? undefined : (
          <Button
            testID={`${testID}-${RETRY}`}
            variant="secondary"
            label={t(failure === "agreement" ? "terms.title" : "error.retry")}
            busy={busy}
            disabled={disabled}
            onPress={again}
          />
        )
      }
    />
  );
}
