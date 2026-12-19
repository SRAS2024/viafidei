/**
 * Whether the phone can reach the internet, as the 1.4 code asks it (the account, the photo, Log
 * out of every device, the Parish tab, the syncs). Since 1.5 there is one rule for the whole app,
 * in src/offline/network.ts (the app-wide offline line, what is kept for offline reading): these
 * are that rule, under the names they had. The Parish tab no longer watches the phone's word
 * (useOnline, 1.4): it tries the site (src/parish/web/probe.ts).
 */
import { networkNow, reachable } from "@/offline/network";

/** Pure: a network state that may reach the internet (unknown counts as yes). */
export const isOnline = reachable;

/** Whether this device is online now, asked once before something that needs the server. */
export async function onlineNow(): Promise<boolean> {
  return (await networkNow()).online;
}
