import type { MessageKey, Translate } from "@/i18n";
import type { PlayerError, Snapshot } from "./engine";

const ERROR_KEY: Record<PlayerError, MessageKey> = {
  missing: "site:prayAlong.status.missing",
  unavailable: "site:prayAlong.status.unavailable",
  offline: "prayAlong.offlineNotDownloaded",
  busy: "site:auth.error.rateLimited",
  failed: "site:prayAlong.status.error",
};

/** Pure and tested: how a pray-along stands, in words ("" while nothing has been prayed). */
export function prayAlongWords(
  t: Translate,
  snap: Pick<Snapshot, "state" | "error"> & Partial<Pick<Snapshot, "busy">>,
): string {
  switch (snap.state) {
    case "preparing":
      return t(snap.busy ? "prayAlong.busy" : "site:prayAlong.status.loading");
    case "playing":
      return t("site:prayAlong.status.playing");
    case "paused":
      return t("site:prayAlong.status.paused");
    case "waiting":
      return t("prayAlong.waitingNetwork");
    case "finished":
      return t("site:prayAlong.status.finished");
    case "stopped":
      return t("site:prayAlong.status.stopped");
    case "error":
      return snap.error ? t(ERROR_KEY[snap.error]) : "";
    default:
      return "";
  }
}
