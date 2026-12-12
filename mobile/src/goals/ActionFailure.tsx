import { Button, Notice } from "@/components";
import { useT } from "@/i18n";
import type { GoalActions } from "./useGoalActions";
import { actionFailure } from "./words";

/**
 * Why the last thing asked for was not done (said as it happened: useGoalActions), by the
 * controls it was asked with, and Try again where trying again can help.
 */
export function ActionFailure({
  doing,
  failed,
  again,
}: Pick<GoalActions, "doing" | "failed" | "again">) {
  const t = useT();
  if (!failed) return null;
  const { action, failure } = failed;
  const final = failure === "completed" || failure === "missing" || failure === "unavailable";
  return (
    <Notice
      testID="goal-failure"
      tone={failure === "offline" ? "offline" : "error"}
      text={t(actionFailure(failure))}
      action={
        final ? undefined : (
          <Button
            testID="goal-retry"
            variant="secondary"
            label={t("error.retry")}
            busy={doing === action.of}
            disabled={doing !== null}
            onPress={again}
          />
        )
      }
    />
  );
}
