import type { MessageKey, Translate } from "@/i18n";

/** The reasons a parish withdrawal may give (docs/api-v1.md §4.4); any other reads as none. */
export const PARISH_WITHDRAWAL_REASONS = [
  "closed",
  "not_in_communion",
  "not_catholic",
  "duplicate",
] as const;

/** Pure and tested: a parish's reason in words ("It has closed."), or null for none or an unknown one. */
export function withdrawnReason(t: Translate, reason: string | null | undefined): string | null {
  return reason && (PARISH_WITHDRAWAL_REASONS as readonly string[]).includes(reason)
    ? t(`parish.withdrawn.reason.${reason}` as MessageKey)
    : null;
}

/** Pure and tested: a withdrawn favorite's line ("No longer listed. It has closed."). */
export function withdrawnLine(t: Translate, reason: string | null | undefined): string {
  return [t("favorites.withdrawn"), withdrawnReason(t, reason)].filter(Boolean).join(" ");
}

/** Pure and tested: "Your parish, <name>, is no longer listed. It has closed." */
export function parishNoticeText(
  t: Translate,
  notice: { name: string; reason: string | null },
): string {
  return [t("parish.withdrawn.mine", { name: notice.name }), withdrawnReason(t, notice.reason)]
    .filter(Boolean)
    .join(" ");
}
