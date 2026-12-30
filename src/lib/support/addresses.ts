import { SUPPORT_ADDRESS } from "./fields";

/**
 * Support's two addresses. Its email comes from etviafidei.com, which sends mail and receives
 * none; an answer goes to the support inbox, where Averentium's mail room reads it once and
 * passes Via Fidei's here (docs/support-inbound.md).
 */
export const SUPPORT_SENDER = "support@etviafidei.com";
export const SUPPORT_FROM = `Via Fidei Support <${SUPPORT_SENDER}>`;

/** Mail from any of these is the desk's own, or the site's, come back: never a request. */
export const OWN_ADDRESSES: readonly string[] = [
  SUPPORT_SENDER,
  "notifications@etviafidei.com",
  SUPPORT_ADDRESS,
];
