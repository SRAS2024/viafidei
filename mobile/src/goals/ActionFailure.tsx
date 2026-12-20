import { FailureNotice } from "@/components";
import { useT } from "@/i18n";
import { useOfflineNow } from "@/offline/network";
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
  // Its words follow the network, drawn (round 4, round 2: src/waiting/words.ts asNetworkIs).
  const offline = useOfflineNow();
  if (!failed) return null;
  const { action, failure } = failed;
  return (
    <FailureNotice
      testID="goal"
      failure={failure}
      text={t(actionFailure(failure, offline))}
      busy={doing === action.of}
      disabled={doing !== null}
      again={again}
    />
  );
}
