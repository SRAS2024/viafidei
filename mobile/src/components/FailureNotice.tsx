import { useT } from "@/i18n";
import { Button } from "./Button";
import { Notice } from "./Notice";

/** The ways a goal's, a journal's or a milestone's call fails that asking again cannot change. */
const FINAL: ReadonlySet<string> = new Set(["completed", "missing", "unavailable"]);

/**
 * Why something asked for was not done, where it was asked for: a goal, a journal, a milestone
 * (1.4). It is said as it happens, by whoever asked (announceAfterClosing), so the notice is not
 * live. It offers Try again where that can help. What waits for the Terms & Conditions has their
 * name on the button instead: asked again, they open. The notice stays while that is under way,
 * so the screen reader keeps its place on the button.
 */
export function FailureNotice({
  testID,
  failure,
  text,
  busy = false,
  disabled = false,
  again,
}: {
  /** `<testID>-failure` is the notice, `<testID>-retry` its button. */
  testID: string;
  /** As the calls tell them apart (src/api/goals.ts, journal.ts, milestones.ts). */
  failure: string;
  text: string;
  /** It is being asked for again. */
  busy?: boolean;
  /** Something else is under way. */
  disabled?: boolean;
  again: () => void;
}) {
  const t = useT();
  return (
    <Notice
      testID={`${testID}-failure`}
      tone={failure === "offline" ? "offline" : "error"}
      text={text}
      action={
        FINAL.has(failure) ? undefined : (
          <Button
            testID={`${testID}-retry`}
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
