import type { ApiError } from "@/api/errors";
import type { ApiErrorCode } from "@/api/types";
import { useT, type MessageKey } from "@/i18n";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { useScreenFocus } from "./Screen";

/** Asked for again, the website would answer the same. */
const FINAL: ReadonlySet<ApiErrorCode> = new Set(["not_found", "withdrawn"]);

/** Pure and tested: the heading of a page that could not be shown and has no name to show. */
export function pageFailureTitle(code: ApiErrorCode): MessageKey {
  if (code === "offline") return "offline.title";
  return code === "not_found" ? "notFound.title" : "error.title";
}

function reason(code: ApiErrorCode): MessageKey {
  switch (code) {
    case "offline":
      return "offline.nothingSaved";
    case "not_found":
      return "notFound.body";
    case "withdrawn":
      return "error.withdrawn";
    case "rate_limited":
      return "site:auth.error.rateLimited";
    default:
      return "error.generic";
  }
}

/**
 * Why a page of the website's (an item, its sources, an Hour, …) could not be shown: the same
 * words wherever it is opened, and Try again where asking again can help. The button goes as the
 * page is asked for again, so the screen reader is put on the heading then.
 */
export function PageFailure({
  error,
  reload,
  testID,
}: {
  error: Pick<ApiError, "code">;
  reload: () => void;
  testID?: string;
}) {
  const t = useT();
  const screen = useScreenFocus();
  return (
    <Notice
      live
      testID={testID}
      tone={error.code === "offline" ? "offline" : "error"}
      text={t(reason(error.code))}
      action={
        FINAL.has(error.code) ? undefined : (
          <Button
            variant="secondary"
            label={t("error.retry")}
            onPress={() => {
              reload();
              screen?.focusHeading(250);
            }}
          />
        )
      }
    />
  );
}
